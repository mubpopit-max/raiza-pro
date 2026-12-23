import { Injectable } from '@nestjs/common';
import { MembershipTier, MembershipSubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  plans() {
    return {
      billingEnabled: false,
      currency: null,
      plans: [
        { tier: MembershipTier.FREE, name: 'RAIZA FREE', description: 'Core social features at no cost.' },
        { tier: MembershipTier.PLUS, name: 'RAIZA PLUS', description: 'An optional upgraded membership.' },
        { tier: MembershipTier.PRO_VIP, name: 'RAIZA PRO VIP', description: 'An advanced creator and community membership.' },
        { tier: MembershipTier.BUSINESS, name: 'RAIZA BUSINESS', description: 'Tools intended for organizations and businesses.' },
      ],
      notice: 'Checkout and paid benefits remain disabled until prices, terms and an approved payment provider are configured.',
    };
  }

  async current(userId: string) {
    const now = new Date();
    const subscription = await this.prisma.membershipSubscription.findFirst({
      where: {
        userId,
        status: MembershipSubscriptionStatus.ACTIVE,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, tier: true, status: true, startsAt: true, endsAt: true, createdAt: true },
    });
    return {
      tier: subscription?.tier ?? MembershipTier.FREE,
      subscription,
      entitlementsActive: Boolean(subscription),
      note: subscription ? 'Membership is active.' : 'Free membership is active. Paid entitlements are not granted without a verified payment.',
    };
  }
}
