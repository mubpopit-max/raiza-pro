import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommentStatus, MediaJobStatus, MediaStatus, PostStatus, ReportStatus, UserStatus, WalletAsset } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async overview(role: string) {
    if (role !== 'ADMIN') throw new ForbiddenException('Administrator access required');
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
