import { ForbiddenException } from '@nestjs/common';
import { AdminAnalyticsService } from './admin-analytics.service';

describe('AdminAnalyticsService', () => {
  const prisma = {
    user: { count: jest.fn(), groupBy: jest.fn() },
    post: { count: jest.fn() },
    comment: { count: jest.fn() },
    report: { count: jest.fn() },
    mediaAsset: { count: jest.fn() },
    mediaProcessingJob: { count: jest.fn() },
    contentSafetyFlag: { count: jest.fn().mockResolvedValue(0) },
    community: { count: jest.fn() },
    marketplaceItem: { count: jest.fn() },
    marketplaceOrder: { count: jest.fn() },
    walletAccount: { groupBy: jest.fn() },
    adminAccessGrant: { upsert: jest.fn(), findUnique: jest.fn() },
    userFindUniquePlaceholder: undefined,
  };
  let service: AdminAnalyticsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminAnalyticsService(prisma as never, { get: jest.fn().mockReturnValue('owner@example.com') } as never);
    (prisma as any).user.findUnique = jest.fn().mockResolvedValue({ id: 'owner-id' });
    prisma.adminAccessGrant.findUnique.mockResolvedValue({ active: true, isOwner: true, permissions: ['dashboard.read'] });
    prisma.user.count.mockResolvedValue(1);
    prisma.post.count.mockResolvedValue(2);
    prisma.comment.count.mockResolvedValue(3);
    prisma.report.count.mockResolvedValue(4);
    prisma.mediaAsset.count.mockResolvedValue(5);
    prisma.mediaProcessingJob.count.mockResolvedValue(0);
    prisma.community.count.mockResolvedValue(6);
    prisma.marketplaceItem.count.mockResolvedValue(7);
    prisma.marketplaceOrder.count.mockResolvedValue(8);
    prisma.walletAccount.groupBy.mockResolvedValue([
      { asset: 'RZC', _sum: { balance: 900n } },
      { asset: 'RAIZA_CASH', _sum: { balance: 120n } },
    ]);
    prisma.user.groupBy.mockResolvedValue([{ ageAssuranceStatus: 'UNVERIFIED', _count: { _all: 1 } }]);
  });

  it('denies non-administrator access', async () => {
    await expect(service.overview('user-id', 'USER')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.count).not.toHaveBeenCalled();
  });

  it('returns platform metrics and explicitly labels wallet values as internal ledger balances', async () => {
    const result = await service.overview('owner-id', 'ADMIN');
    expect(result.users.total).toBe(1);
    expect(result.marketplace.paidOrders).toBe(8);
    expect(result.walletLedgerBalances).toMatchObject({ RZC: '900', RAIZA_CASH: '120' });
    expect(result.walletLedgerBalances.note).toContain('Internal ledger balances only');
  });
});
