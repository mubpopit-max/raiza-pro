import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FollowStatus, ProfileVisibility, PostStatus, PostAgeRating } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { FeedQueryDto } from '../posts/dto/feed-query.dto';

@Injectable()
export class SocialService {
  constructor(private readonly prisma: PrismaService) {}

  private async isBlocked(viewerId: string, targetId: string) {
    const relation = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: targetId },
          { blockerId: targetId, blockedId: viewerId },
        ],
      },
      select: { id: true },
    });
    return Boolean(relation);
  }

  async blockUser(viewerId: string, targetId: string) {
    if (viewerId === targetId) throw new BadRequestException('You cannot block your own account');
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!target) throw new NotFoundException('Account not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.userBlock.upsert({
        where: { blockerId_blockedId: { blockerId: viewerId, blockedId: targetId } },
        create: { blockerId: viewerId, blockedId: targetId },
        update: {},
      });
      await tx.follow.deleteMany({
        where: {
          OR: [
            { followerId: viewerId, followingId: targetId },
            { followerId: targetId, followingId: viewerId },
          ],
        },
      });
    });
    return { success: true, blocked: true };
  }

  async unblockUser(viewerId: string, targetId: string) {
    const result = await this.prisma.userBlock.deleteMany({
      where: { blockerId: viewerId, blockedId: targetId },
    });
    return { success: true, unblocked: result.count > 0 };
  }

  async listBlockedUsers(viewerId: string, query: FeedQueryDto) {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerId: viewerId },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { blocked: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    return { items: items.map(({ blocked, ...block }) => ({ ...block, user: blocked })), nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  private async isAcceptedFollower(viewerId: string, targetId: string) {
    if (await this.isBlocked(viewerId, targetId)) return false;
    if (viewerId === targetId) return true;
    const relation = await this.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { status: true },
    });
    return relation?.status === FollowStatus.ACCEPTED;
  }

  async follow(viewerId: string, targetId: string) {
    if (viewerId === targetId) throw new BadRequestException('You cannot follow your own account');
    if (await this.isBlocked(viewerId, targetId)) throw new BadRequestException('This connection is unavailable');
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true, visibility: true } });
    if (!target) throw new NotFoundException('Account not found');
    const existing = await this.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { status: true },
    });
    if (existing) return { status: existing.status, alreadyExists: true };
    const status = target.visibility === ProfileVisibility.PRIVATE ? FollowStatus.PENDING : FollowStatus.ACCEPTED;
    try {
      const relation = await this.prisma.follow.create({
        data: { followerId: viewerId, followingId: targetId, status },
        select: { status: true },
      });
      return { status: relation.status, alreadyExists: false };
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      const concurrent = await this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
        select: { status: true },
      });
      if (!concurrent) throw error;
      return { status: concurrent.status, alreadyExists: true };
    }
  }

  async unfollow(viewerId: string, targetId: string) {
    await this.prisma.follow.deleteMany({ where: { followerId: viewerId, followingId: targetId } });
    return { success: true };
  }

  async getFollowStatus(viewerId: string, targetId: string) {
    const relation = await this.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { status: true },
    });
    return { status: relation?.status ?? 'NONE' };
  }

  async getProfile(viewerId: string, targetId: string) {
    const profile = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true, username: true, displayName: true, bio: true, avatarUrl: true,
        visibility: true, createdAt: true,
        _count: { select: { followers: { where: { status: FollowStatus.ACCEPTED } }, following: { where: { status: FollowStatus.ACCEPTED } }, posts: true } },
      },
    });
    if (!profile || await this.isBlocked(viewerId, targetId)) throw new NotFoundException('Account not found');
    if (profile.visibility !== ProfileVisibility.PUBLIC && !(await this.isAcceptedFollower(viewerId, targetId))) {
      throw new NotFoundException('Account not found');
    }
    return profile;
  }

  async listProfilePosts(viewerId: string, targetId: string, query: FeedQueryDto) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, visibility: true },
    });
    if (!target || await this.isBlocked(viewerId, targetId)) throw new NotFoundException('Account not found');
    const isOwner = viewerId === targetId;
    if (!isOwner && target.visibility !== ProfileVisibility.PUBLIC &&
      !(await this.isAcceptedFollower(viewerId, targetId))) {
      throw new NotFoundException('Account not found');
    }
    const rows = await this.prisma.post.findMany({
      where: {
        authorId: targetId,
        status: PostStatus.PUBLISHED,
        ...(!isOwner ? { ageRating: PostAgeRating.ALL_AGES } : {}),
      },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, content: true, visibility: true, ageRating: true, createdAt: true,
        mediaAsset: { select: { id: true, kind: true, status: true } },
        _count: { select: { reactions: true, comments: { where: { status: 'PUBLISHED' } }, views: true } },
      },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async listConnections(viewerId: string, targetId: string, direction: 'followers' | 'following', query: FeedQueryDto) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true, visibility: true } });
    if (!target || await this.isBlocked(viewerId, targetId)) throw new NotFoundException('Account not found');
    if (target.visibility !== ProfileVisibility.PUBLIC && !(await this.isAcceptedFollower(viewerId, targetId))) {
      throw new NotFoundException('Account not found');
    }
    const rows = await this.prisma.follow.findMany({
      where: {
        status: FollowStatus.ACCEPTED,
        ...(direction === 'followers' ? { followingId: targetId } : { followerId: targetId }),
      },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        follower: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        following: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const page = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    const items = page.map(({ follower, following, ...relation }) => ({
      ...relation,
      user: direction === 'followers' ? follower : following,
    }));
    return { items, nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null };
  }

  async listFollowRequests(userId: string, query: FeedQueryDto) {
    const rows = await this.prisma.follow.findMany({
      where: { followingId: userId, status: FollowStatus.PENDING },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { follower: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async respondToFollowRequest(userId: string, followerId: string, accept: boolean) {
    if (accept) {
      const result = await this.prisma.follow.updateMany({
        where: { followerId, followingId: userId, status: FollowStatus.PENDING },
        data: { status: FollowStatus.ACCEPTED },
      });
      if (!result.count) throw new NotFoundException('Follow request not found');
      return { status: FollowStatus.ACCEPTED };
    }
    const result = await this.prisma.follow.deleteMany({
      where: { followerId, followingId: userId, status: FollowStatus.PENDING },
    });
    if (!result.count) throw new NotFoundException('Follow request not found');
    return { status: 'REJECTED' };
  }
}
