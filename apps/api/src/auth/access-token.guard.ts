import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: { sub: string; username: string; role: string };
    }>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Access token required');
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; sid: string; username: string; role: string; typ: string }>(
        token, { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET') },
      );
      if (payload.typ !== 'access' || !payload.sub || !payload.sid) throw new Error('Wrong token type');
      const session = await this.prisma.refreshSession.findFirst({
        where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (!session) throw new Error('Session revoked');
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub }, select: { id: true, username: true, email: true, role: true, status: true },
      });
      if (!user || user.status !== UserStatus.ACTIVE) throw new Error('Account inactive');
      const ownerEmail = (this.config.get<string>('RAIZA_ADMIN_OWNER_EMAIL') ?? '').trim().toLowerCase();
      const effectiveRole = ownerEmail && user.email.toLowerCase() === ownerEmail ? 'ADMIN' : user.role;
      request.user = { sub: user.id, username: user.username, role: effectiveRole };
      return true;
    } catch {
      throw new UnauthorizedException('Access token is invalid or account is inactive');
    }
  }
}
