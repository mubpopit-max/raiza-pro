import {
  ConflictException, ForbiddenException, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private async issueSession(user: { id: string; username: string; role: string }) {
    const sessionId = randomUUID();
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, username: user.username, role: user.role, typ: 'access' },
      { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: this.config.get('ACCESS_TOKEN_TTL', '15m') },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, sid: sessionId, typ: 'refresh' },
      { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'), expiresIn: this.config.get('REFRESH_TOKEN_TTL', '30d') },
    );
    const decoded = this.jwt.decode(refreshToken) as { exp: number };
    await this.prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: this.digest(refreshToken),
        expiresAt: new Date(decoded.exp * 1000),
      },
    });
    return { accessToken, refreshToken, tokenType: 'Bearer' };
  }

  async register(dto: RegisterDto) {
    const username = dto.username.toLowerCase();
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Username or email is already in use');

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    try {
      const user = await this.prisma.user.create({
        data: { username, email, displayName: dto.displayName.trim(), passwordHash },
        select: { id: true, username: true, email: true, displayName: true, status: true, createdAt: true },
      });
      return {
        user,
        verificationRequired: true,
        message: 'Account created. Verify the email address before signing in.',
      };
    } catch {
      throw new ConflictException('Username or email is already in use');
    }
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active or email is not verified');
    }
    const tokens = await this.issueSession(user);
    return {
      user: { id: user.id, username: user.username, email: user.email, displayName: user.displayName, role: user.role },
      ...tokens,
    };
  }

  async refresh(token: string) {
    let payload: { sub: string; sid: string; typ: string };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (payload.typ !== 'refresh' || !payload.sid || !payload.sub) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    const session = await this.prisma.refreshSession.findUnique({ where: { id: payload.sid }, include: { user: true } });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date() ||
        session.tokenHash !== this.digest(token) || session.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Refresh session is no longer valid');
    }

    const nextSessionId = randomUUID();
    const nextRefresh = await this.jwt.signAsync(
      { sub: session.userId, sid: nextSessionId, typ: 'refresh' },
      { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'), expiresIn: this.config.get('REFRESH_TOKEN_TTL', '30d') },
    );
    const decoded = this.jwt.decode(nextRefresh) as { exp: number };
    const accessToken = await this.jwt.signAsync(
      { sub: session.user.id, username: session.user.username, role: session.user.role, typ: 'access' },
      { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: this.config.get('ACCESS_TOKEN_TTL', '15m') },
    );

    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.refreshSession.updateMany({
        where: { id: session.id, revokedAt: null, tokenHash: this.digest(token) },
        data: { revokedAt: new Date(), replacedBySessionId: nextSessionId },
      });
      if (changed.count !== 1) throw new UnauthorizedException('Refresh token has already been used');
      await tx.refreshSession.create({
        data: { id: nextSessionId, userId: session.userId, tokenHash: this.digest(nextRefresh), expiresAt: new Date(decoded.exp * 1000) },
      });
    });
    return { accessToken, refreshToken: nextRefresh, tokenType: 'Bearer' };
  }

  async logout(token: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sid: string; sub: string; typ: string }>(token, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      if (payload.typ === 'refresh' && payload.sid) {
        await this.prisma.refreshSession.updateMany({
          where: { id: payload.sid, userId: payload.sub, tokenHash: this.digest(token), revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    } catch {
      // Logout is idempotent: invalid or expired tokens are already unusable.
    }
    return { success: true };
  }
}
