import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommentStatus, MediaJobStatus, MediaStatus, PostStatus, ReportStatus, UserStatus, WalletAsset } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async overview(userId: string, role: string) {
    if (role !== 'ADMIN') throw new ForbiddenException('Administrator access required');
    const ownerEmail = (this.config.get<string>('RAIZA_ADMIN_OWNER_EMAIL') ?? '').trim().toLowerCase();
    if (!ownerEmail) throw new ForbiddenException('Primary administrator has not been configured');
    const owner = await this.prisma.user.findUnique({ where: { email: ownerEmail }, select: { id: true } });
    if (!owner) throw new ForbiddenException('Primary administrator account was not found');
    if (userId === owner.id) {
      await this.prisma.adminAccessGrant.upsert({
        where: { userId },
        create: { userId, isOwner: true, active: true, permissions: ['dashboard.read', 'users.manage', 'memberships.manage', 'content.manage', 'moderation.manage', 'wallets.read', 'wallets.manage', 'creators.manage', 'marketplace.manage', 'communities.manage', 'settings.manage', 'reports.read', 'audit.read', 'staff.manage'] },
        update: { isOwner: true, active: true },
      });
    }
    const grant = await this.prisma.adminAccessGrant.findUnique({ where: { userId }, select: { active: true, isOwner: true, permissions: true } });
    if (!grant?.active || (!grant.isOwner && !grant.permissions.includes('dashboard.read'))) {
      throw new ForbiddenException('Dashboard permission required');
    }
    const [
      totalUsers, activeUsers, suspendedUsers, publishedPosts, hiddenPosts,
      publishedComments, openReports, reviewingReports, processingMedia,
      failedMediaJobs, communities, activeListings, paidOrders, openSafetyFlags, walletTotals,
      ageAssurance,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
      this.prisma.post.count({ where: { status: PostStatus.PUBLISHED } }),
      this.prisma.post.count({ where: { status: PostStatus.HIDDEN } }),
      this.prisma.comment.count({ where: { status: CommentStatus.PUBLISHED } }),
      this.prisma.report.count({ where: { status: ReportStatus.OPEN } }),
      this.prisma.report.count({ where: { status: ReportStatus.REVIEWING } }),
      this.prisma.mediaAsset.count({ where: { status: MediaStatus.PROCESSING } }),
      this.prisma.mediaProcessingJob.count({ where: { status: MediaJobStatus.FAILED } }),
      this.prisma.community.count(),
      this.prisma.marketplaceItem.count({ where: { status: 'ACTIVE' } }),
      this.prisma.marketplaceOrder.count({ where: { status: 'PAID' } }),
      this.prisma.contentSafetyFlag.count({ where: { status: 'OPEN' } }),
      this.prisma.walletAccount.groupBy({
        by: ['asset'],
        _sum: { balance: true },
      }),
      this.prisma.user.groupBy({
        by: ['ageAssuranceStatus'],
        _count: { _all: true },
      }),
    ]);

    const balances = Object.fromEntries(walletTotals.map((entry) => [entry.asset, entry._sum.balance?.toString() ?? '0']));
    const ageStatusCounts = Object.fromEntries(ageAssurance.map((entry) => [entry.ageAssuranceStatus, entry._count._all]));

    return {
      generatedAt: new Date().toISOString(),
      users: { total: totalUsers, active: activeUsers, suspended: suspendedUsers },
      content: { publishedPosts, hiddenPosts, publishedComments },
      moderation: { openReports, reviewingReports, openAutomatedFlags: openSafetyFlags },
      media: { processing: processingMedia, failedJobs: failedMediaJobs },
      communities,
      marketplace: { activeListings, paidOrders },
      walletLedgerBalances: {
        RZC: balances[WalletAsset.RZC] ?? '0',
        RAIZA_CASH: balances[WalletAsset.RAIZA_CASH] ?? '0',
        note: 'Internal ledger balances only; not bank or payment-provider settlement totals.',
      },
      ageAssurance: ageStatusCounts,
    };
  }
}
