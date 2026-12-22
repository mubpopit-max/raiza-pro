import { Injectable } from '@nestjs/common';
import { AgeAssuranceStatus, AgeBand, CommunityVisibility, PostAgeRating, PostStatus, PostVisibility, ProfileVisibility, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';

@Injectable()
export class DiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async search(userId: string, query: DiscoveryQueryDto) {
    const term = query.q.trim();
    const viewer = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageBand: true, ageAssuranceStatus: true } });
    const allowedRatings: PostAgeRating[] = [PostAgeRating.ALL_AGES];
    if ((viewer?.ageBand === AgeBand.AGE_13_TO_17 || viewer?.ageBand === AgeBand.AGE_18_PLUS) && viewer?.ageAssuranceStatus !== AgeAssuranceStatus.REJECTED) allowedRatings.push(PostAgeRating.TEEN_13_PLUS);
    if (viewer?.ageBand === AgeBand.AGE_18_PLUS && viewer.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED) allowedRatings.push(PostAgeRating.ADULT_18_PLUS);
    const blocks = await this.prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedUserIds = blocks.map((block) => block.blockerId === userId ? block.blockedId : block.blockerId);
    const contains = { contains: term, mode: 'insensitive' as const };
    const [users, posts, communities] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          id: { notIn: [userId, ...blockedUserIds] },
          status: UserStatus.ACTIVE,
          visibility: ProfileVisibility.PUBLIC,
          OR: [{ username: contains }, { displayName: contains }],
        },
        take: query.limit,
        orderBy: [{ username: 'asc' }, { id: 'asc' }],
        select: { id: true, username: true, displayName: true, bio: true, avatarUrl: true },
      }),
      this.prisma.post.findMany({
        where: {
          status: PostStatus.PUBLISHED,
          ageRating: { in: allowedRatings },
          visibility: PostVisibility.PUBLIC,
          content: contains,
          authorId: { notIn: blockedUserIds },
          author: { status: UserStatus.ACTIVE, visibility: ProfileVisibility.PUBLIC },
        },
        take: query.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, content: true, createdAt: true,
          author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
          mediaAsset: { select: { id: true, kind: true, status: true } },
          _count: { select: { reactions: true, comments: { where: { status: 'PUBLISHED' } } } },
        },
      }),
      this.prisma.community.findMany({
        where: { visibility: CommunityVisibility.PUBLIC, OR: [{ name: contains }, { description: contains }, { slug: contains }] },
        take: query.limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, name: true, slug: true, description: true, createdAt: true,
          _count: { select: { members: { where: { status: 'ACTIVE' } } } },
        },
      }),
    ]);
    return { query: term, users, posts, communities };
  }
}
