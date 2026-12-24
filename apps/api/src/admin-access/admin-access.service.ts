import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

const ALLOWED_PERMISSIONS = [
  'dashboard.read', 'users.manage', 'memberships.manage', 'content.manage',
  'moderation.manage', 'wallets.read', 'wallets.manage', 'creators.manage',
  'marketplace.manage', 'communities.manage', 'settings.manage',
  'reports.read', 'audit.read', 'staff.manage',
] as const;

@Injectable()
export class AdminAccessService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  private async ownerId() {
    const email = (this.config.get<string>('RAIZA_ADMIN_OWNER_EMAIL') ?? '').trim().toLowerCase();
    if (!email) return '';
    const owner = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    return owner?.id ?? '';
  }

  private async assertAdmin(userId: string, role: string) {
    if (role !== AccountRole.ADMIN) throw new ForbiddenException('Administrator access required');
    const ownerId = await this.ownerId();
    if (!ownerId) throw new ForbiddenException('Primary administrator has not been configured');
    if (userId !== ownerId) throw new ForbiddenException('Only the primary administrator can manage staff access');
  }

  private validatePermissions(value: unknown): string[] {
    if (!Array.isArray(value) || value.length === 0 || value.some((p) => typeof p !== 'string' || !ALLOWED_PERMISSIONS.includes(p as typeof ALLOWED_PERMISSIONS[number]))) {
      throw new BadRequestException({ message: 'Choose one or more valid administrative permissions', allowedPermissions: ALLOWED_PERMISSIONS });
    }
    return [...new Set(value as string[])];
  }

  async me(userId: string, role: string) {
    if (role !== AccountRole.ADMIN) throw new ForbiddenException('Administrator access required');
    const ownerId = await this.ownerId();
    const isOwner = !!ownerId && userId === ownerId;
    if (isOwner) {
      await this.prisma.adminAccessGrant.upsert({
        where: { userId }, create: { userId, isOwner: true, active: true, permissions: [...ALLOWED_PERMISSIONS] },
        update: { isOwner: true, active: true, permissions: [...ALLOWED_PERMISSIONS] },
      });
    }
    const grant = await this.prisma.adminAccessGrant.findUnique({ where: { userId }, select: { permissions: true, isOwner: true, active: true } });
    if (!grant?.active) throw new ForbiddenException('Administrative access is disabled');
    return { isOwner: grant.isOwner, permissions: grant.permissions, availablePermissions: ALLOWED_PERMISSIONS };
  }

  async listStaff(userId: string, role: string) {
    await this.assertAdmin(userId, role);
    const items = await this.prisma.adminAccessGrant.findMany({
      where: { isOwner: false },
      orderBy: { createdAt: 'desc' },
      select: { id: true, permissions: true, active: true, createdAt: true, updatedAt: true,
        user: { select: { id: true, username: true, email: true, displayName: true, status: true } } },
    });
    return { items };
  }

  async grantStaff(actorId: string, role: string, body: { email?: string; permissions?: string[] }) {
    await this.assertAdmin(actorId, role);
    const email = (body.email ?? '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Employee email is required');
    const permissions = this.validatePermissions(body.permissions);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new NotFoundException('An active, verified user with this email was not found');
    if (user.id === await this.ownerId()) throw new BadRequestException('The primary administrator cannot be managed as staff');
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { role: AccountRole.ADMIN } });
      const grant = await tx.adminAccessGrant.upsert({
        where: { userId: user.id },
        create: { userId: user.id, permissions, active: true, isOwner: false, grantedById: actorId },
        update: { permissions, active: true, isOwner: false, grantedById: actorId },
        select: { id: true, permissions: true, active: true, userId: true },
      });
      await tx.adminAuditLog.create({ data: { actorId, targetId: user.id, action: 'STAFF_ACCESS_GRANTED', details: { permissions } } });
      return grant;
    });
    return result;
  }

  async updateStaff(actorId: string, role: string, id: string, body: { permissions?: string[]; active?: boolean }) {
    await this.assertAdmin(actorId, role);
    const existing = await this.prisma.adminAccessGrant.findUnique({ where: { id } });
    if (!existing || existing.isOwner) throw new NotFoundException('Staff access record not found');
    if (body.permissions === undefined && body.active === undefined) throw new BadRequestException('No changes supplied');
    const data: { permissions?: string[]; active?: boolean } = {};
    if (body.permissions !== undefined) data.permissions = this.validatePermissions(body.permissions);
    if (body.active !== undefined) data.active = body.active;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.adminAccessGrant.update({ where: { id }, data, select: { id: true, userId: true, permissions: true, active: true } });
      await tx.user.update({ where: { id: existing.userId }, data: { role: updated.active ? AccountRole.ADMIN : AccountRole.USER } });
      await tx.adminAuditLog.create({ data: { actorId, targetId: existing.userId, action: 'STAFF_ACCESS_UPDATED', details: data } });
      return updated;
    });
  }

  async revokeStaff(actorId: string, role: string, id: string) {
    await this.assertAdmin(actorId, role);
    const existing = await this.prisma.adminAccessGrant.findUnique({ where: { id } });
    if (!existing || existing.isOwner) throw new NotFoundException('Staff access record not found');
    return this.prisma.$transaction(async (tx) => {
      await tx.adminAccessGrant.update({ where: { id }, data: { active: false } });
      await tx.user.update({ where: { id: existing.userId }, data: { role: AccountRole.USER } });
      await tx.adminAuditLog.create({ data: { actorId, targetId: existing.userId, action: 'STAFF_ACCESS_REVOKED' } });
      return { success: true };
    });
  }
}
