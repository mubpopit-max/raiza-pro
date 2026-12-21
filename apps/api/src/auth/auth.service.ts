import {
  BadRequestException, ConflictException, ForbiddenException, Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ProfileVisibility, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';
import { MailService } from '../mail/mail.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  private digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private async sendOneTimeLink(userId: string, email: string, kind: 'verify' | 'reset') {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.digest(token);
    const expiresAt = new Date(Date.now() + (kind === 'verify' ? 24 : 1) * 60 * 60 * 1000);
    if (kind === 'verify') {
      await this.prisma.emailVerificationToken.deleteMany({ where: { userId, usedAt: null } });
      await this.prisma.emailVerificationToken.create({ data: { userId, tokenHash, expiresAt } });
    } else {
      await this.prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
      await this.prisma.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } });
    }
    try {
      await this.mail.sendAccountLink(
        email,
        kind === 'verify' ? 'Verify your RAIZA PRO account' : 'Reset your RAIZA PRO password',
        kind === 'verify' ? 'Verify your email address' : 'Reset your password',
        kind === 'verify' ? 'verify-email' : 'reset-password',
        token,
      );
    } catch (error) {
      if (kind === 'verify') {
        await this.prisma.emailVerificationToken.deleteMany({ where: { tokenHash } });
      } else {
        await this.prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
      }
      throw error;
    }
  }

  private async issueSession(user: { id: string; username: string; role: string }, metadata: { deviceName?: string; userAgent?: string; ipAddress?: string } = {}) {
    const sessionId = randomUUID();
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, sid: sessionId, username: user.username, role: user.role, typ: 'access' },
      { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: this.config.get('ACCESS_TOKEN_TTL', '15m') },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, sid: sessionId, typ: 'refresh' },
      { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'), expiresIn: this.config.get('REFRESH_TOKEN_TTL', '30d') },
    );
    const decoded = this.jwt.decode(refreshToken) as { exp: number };
    await this.prisma.refreshSession.create({
      data: { id: sessionId, userId: user.id, tokenHash: this.digest(refreshToken), expiresAt: new Date(decoded.exp * 1000), ...metadata },
    });
    return { accessToken, refreshToken, tokenType: 'Bearer' };
  }

  async register(dto: RegisterDto) {
    const username = dto.username.toLowerCase();
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username }, { email }] }, select: { id: true },
    });
    if (existing) throw new ConflictException('Username or email is already in use');
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    let user;
    try {
      user = await this.prisma.user.create({
        data: { username, email, displayName: dto.displayName.trim(), passwordHash },
        select: { id: true, username: true, email: true, displayName: true, status: true, createdAt: true },
      });
    } catch {
      throw new ConflictException('Username or email is already in use');
    }
    await this.sendOneTimeLink(user.id, user.email, 'verify');
    return { user, verificationRequired: true, message: 'A verification link has been sent to your email address.' };
  }

  async verifyEmail(token: string) {
    if (!token || token.length > 256) throw new BadRequestException('Invalid verification link');
    const tokenHash = this.digest(token);
    const record = await this.prisma.emailVerificationToken.findUnique({ where: { tokenHash }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) throw new BadRequestException('Verification link is invalid or expired');
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw new BadRequestException('Verification link has already been used');
      await tx.user.update({
        where: { id: record.userId },
        data: { status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
      });
      await tx.emailVerificationToken.updateMany({
        where: { userId: record.userId, id: { not: record.id }, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
    return { success: true, message: 'Email verified. You can now sign in.' };
  }

  async resendVerification(emailInput: string) {
    const email = (emailInput ?? '').toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.status === UserStatus.PENDING_VERIFICATION) {
      await this.sendOneTimeLink(user.id, user.email, 'verify');
    }
    return { success: true, message: 'If the account needs verification, a new link will be sent.' };
  }

  async login(dto: LoginDto, metadata: { deviceName?: string; userAgent?: string; ipAddress?: string } = {}) {
    const identifier = dto.identifier.toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: identifier }, { username: identifier }] } });
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active or email is not verified');
    }
    const tokens = await this.issueSession(user, metadata);
    return {
      user: { id: user.id, username: user.username, email: user.email, displayName: user.displayName, role: user.role },
      ...tokens,
    };
  }

  async refresh(token: string) {
    let payload: { sub: string; sid: string; typ: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET') });
    } catch { throw new UnauthorizedException('Invalid refresh token'); }
    if (payload.typ !== 'refresh' || !payload.sid || !payload.sub) throw new UnauthorizedException('Invalid refresh token');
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
      { sub: session.user.id, sid: nextSessionId, username: session.user.username, role: session.user.role, typ: 'access' },
      { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: this.config.get('ACCESS_TOKEN_TTL', '15m') },
    );
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.refreshSession.updateMany({
        where: { id: session.id, revokedAt: null, tokenHash: this.digest(token) },
        data: { revokedAt: new Date(), replacedBySessionId: nextSessionId },
      });
      if (changed.count !== 1) throw new UnauthorizedException('Refresh token has already been used');
      await tx.refreshSession.create({
        data: { id: nextSessionId, userId: session.userId, tokenHash: this.digest(nextRefresh), expiresAt: new Date(decoded.exp * 1000), deviceName: session.deviceName, userAgent: session.userAgent, ipAddress: session.ipAddress },
      });
    });
    return { accessToken, refreshToken: nextRefresh, tokenType: 'Bearer' };
  }

  async requestPasswordReset(emailInput: string) {
    const email = (emailInput ?? '').toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.status === UserStatus.ACTIVE) {
      await this.sendOneTimeLink(user.id, user.email, 'reset');
    }
    return { success: true, message: 'If an active account exists for that email, a reset link will be sent.' };
  }

  async resetPassword(token: string, password: string) {
    if (!token || token.length > 256 || !password || password.length < 8 || password.length > 128) {
      throw new BadRequestException('Invalid reset request');
    }
    const tokenHash = this.digest(token);
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) throw new BadRequestException('Reset link is invalid or expired');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw new BadRequestException('Reset link has already been used');
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, id: { not: record.id }, usedAt: null }, data: { usedAt: new Date() },
      });
    });
    return { success: true, message: 'Password updated. Sign in again on your devices.' };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
      throw new BadRequestException('New password must be 8 to 128 characters');
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    return { success: true, message: 'Password changed. Sign in again.' };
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
    } catch { /* Idempotent logout: invalid tokens are already unusable. */ }
    return { success: true };
  }

  async getSessions(userId: string) {
    return this.prisma.refreshSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, deviceName: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.prisma.refreshSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: result.count === 1 };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, displayName: true, bio: true, avatarUrl: true, visibility: true, role: true, status: true, createdAt: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  async updateProfile(userId: string, input: { displayName?: string; bio?: string; avatarUrl?: string | null; visibility?: ProfileVisibility }) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName.trim() } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      },
      select: { id: true, username: true, displayName: true, bio: true, avatarUrl: true, visibility: true, updatedAt: true },
    });
  }
}
