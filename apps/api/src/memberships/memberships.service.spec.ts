import { MembershipTier, MembershipSubscriptionStatus } from '@prisma/client';
import { MembershipsService } from './memberships.service';

describe('MembershipsService', () => {
  const prisma = { membershipSubscription: { findFirst: jest.fn() } };
  let service: MembershipsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MembershipsService(prisma as never);
  });

  it('lists the four membership tiers without inventing prices or enabling checkout', () => {
    const result = service.plans();
    expect(result.billingEnabled).toBe(false);
    expect(result.plans.map((plan) => plan.tier)).toEqual([
      MembershipTier.FREE, MembershipTier.PLUS, MembershipTier.PRO_VIP, MembershipTier.BUSINESS,
    ]);
    expect(result.plans.every((plan) => !('price' in plan))).toBe(true);
  });

  it('returns FREE when no verified active subscription exists', async () => {
    prisma.membershipSubscription.findFirst.mockResolvedValue(null);
    await expect(service.current('user-1')).resolves.toMatchObject({
      tier: MembershipTier.FREE, subscription: null, entitlementsActive: false,
    });
  });

  it('returns only an active, currently valid paid membership', async () => {
    const subscription = {
      id: 'subscription-1', tier: MembershipTier.PLUS,
      status: MembershipSubscriptionStatus.ACTIVE,
      startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 86_400_000),
      createdAt: new Date(),
    };
    prisma.membershipSubscription.findFirst.mockResolvedValue(subscription);
    await expect(service.current('user-1')).resolves.toMatchObject({
      tier: MembershipTier.PLUS, subscription, entitlementsActive: true,
    });
    expect(prisma.membershipSubscription.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'user-1', status: MembershipSubscriptionStatus.ACTIVE }),
    }));
  });
});
