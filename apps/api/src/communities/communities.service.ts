import { ForbiddenException, Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { CommunityMemberRole, CommunityMemberStatus, CommunityVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { CreateCommunityDto } from './dto/create-community.dto';
import { CommunityQueryDto } from './dto/community-query.dto';

@Injectable()
export class CommunitiesService {
  constructor(private readonly prisma: PrismaService) {}

  private async blockedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return blocks.map((block) => block.blockerId === userId ? block.blockedId : block.blockerId);
  }

  async create(userId: string, dto: CreateCommunityDto) {
    const slug = dto.slug.toLowerCase();
    try {
      return await this.prisma.community.create({
        data: {
          ownerId: userId, name: dto.name.trim(), slug,
          description: dto.description?.trim() ?? '',
          visibility: dto.visibility === 'PRIVATE' ? CommunityVisibility.PRIVATE : CommunityVisibility.PUBLIC,
          members: { create: { userId, role: CommunityMemberRole.OWNER, status: CommunityMemberStatus.ACTIVE } },
        },
        select: { id: true, name: true, slug: true, description: true, visibility: true, createdAt: true },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('Community slug is already in use');
      throw error;
    }
  }

  async list(userId: string, query: CommunityQueryDto) {
    const blockedUserIds = await this.blockedUserIds(userId);
    const rows = await this.prisma.community.findMany({
      where: {
        ownerId: { notIn: blockedUserIds },
        OR: [
          { visibility: CommunityVisibility.PUBLIC },
          { members: { some: { userId, status: CommunityMemberStatus.ACTIVE } } },
        ],
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, name: true, slug: true, description: true, visibility: true, createdAt: true,
        _count: { select: { members: { where: { status: CommunityMemberStatus.ACTIVE } } } },
      },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async detail(userId: string, communityId: string) {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      select: {
        id: true, ownerId: true, name: true, slug: true, description: true, visibility: true, createdAt: true,
        _count: { select: { members: { where: { status: CommunityMemberStatus.ACTIVE } } } },
        members: { where: { userId }, select: { role: true, status: true } },
      },
    });
    if (!community || await this.prisma.userBlock.findFirst({
      where: { OR: [{ blockerId: userId, blockedId: community.ownerId }, { blockerId: community.ownerId, blockedId: userId }] },
      select: { id: true },
    }) || (community.visibility === CommunityVisibility.PRIVATE &&
      community.ownerId !== userId && community.members[0]?.status !== CommunityMemberStatus.ACTIVE)) {
      throw new NotFoundException('Community not found');
    }
    const { members, ...result } = community;
    return { ...result, membership: members[0] ?? null };
  }

  async join(userId: string, communityId: string) {
    const community = await this.prisma.community.findUnique({ where: { id: communityId }, select: { id: true, visibility: true } });
    if (!community) throw new NotFoundException('Community not found');
    const status = community.visibility === CommunityVisibility.PRIVATE ? CommunityMemberStatus.PENDING : CommunityMemberStatus.ACTIVE;
    try {
      const membership = await this.prisma.communityMembership.create({
        data: { communityId, userId, status },
        select: { status: true, role: true },
      });
      return { ...membership, alreadyMember: false };
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      const existing = await this.prisma.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } }, select: { status: true, role: true },
      });
      return { ...(existing ?? {}), alreadyMember: true };
    }
  }

  async leave(userId: string, communityId: string) {
    const membership = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId } }, select: { role: true },
    });
    if (!membership) return { success: true };
    if (membership.role === CommunityMemberRole.OWNER) throw new BadRequestException('Transfer ownership before leaving the community');
    await this.prisma.communityMembership.delete({ where: { communityId_userId: { communityId, userId } } });
    return { success: true };
  }

  private async requireManager(userId: string, communityId: string): Promise<CommunityMemberRole> {
    const membership = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId } }, select: { role: true, status: true },
    });
    if (!membership || membership.status !== CommunityMemberStatus.ACTIVE ||
      membership.role !== CommunityMemberRole.OWNER && membership.role !== CommunityMemberRole.ADMIN) {
      throw new ForbiddenException('Community administrator permission required');
    }
    return membership.role;
  }

  async listMembers(userId: string, communityId: string, query: CommunityQueryDto) {
    const blockedUserIds = await this.blockedUserIds(userId);
    const community = await this.prisma.community.findUnique({ where: { id: communityId }, select: { ownerId: true, visibility: true } });
    if (!community) throw new NotFoundException('Community not found');
    const blocked = await this.prisma.userBlock.findFirst({
      where: { OR: [{ blockerId: userId, blockedId: community.ownerId }, { blockerId: community.ownerId, blockedId: userId }] },
      select: { id: true },
    });
    if (blocked) throw new NotFoundException('Community not found');
    if (community.visibility === CommunityVisibility.PRIVATE) {
      const own = await this.prisma.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } }, select: { status: true },
      });
      if (own?.status !== CommunityMemberStatus.ACTIVE) throw new NotFoundException('Community not found');
    }
    const rows = await this.prisma.communityMembership.findMany({
      where: { communityId, status: CommunityMemberStatus.ACTIVE, userId: { notIn: blockedUserIds } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async listJoinRequests(userId: string, communityId: string, query: CommunityQueryDto) {
    const blockedUserIds = await this.blockedUserIds(userId);
    await this.requireManager(userId, communityId);
    const rows = await this.prisma.communityMembership.findMany({
      where: { communityId, status: CommunityMemberStatus.PENDING, userId: { notIn: blockedUserIds } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        userId: true,
        createdAt: true,
        user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async approve(userId: string, communityId: string, memberId: string) {
    await this.requireManager(userId, communityId);
    const result = await this.prisma.communityMembership.updateMany({
      where: { communityId, userId: memberId, status: CommunityMemberStatus.PENDING },
      data: { status: CommunityMemberStatus.ACTIVE },
    });
    if (!result.count) throw new NotFoundException('Pending membership request not found');
    return { status: CommunityMemberStatus.ACTIVE };
  }

  async setRole(userId: string, communityId: string, memberId: string, role: 'ADMIN' | 'MODERATOR' | 'MEMBER') {
    const actorRole = await this.requireManager(userId, communityId);
    const target = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId: memberId } }, select: { role: true, status: true },
    });
    if (!target || target.status !== CommunityMemberStatus.ACTIVE) throw new NotFoundException('Active member not found');
    if (target.role === CommunityMemberRole.OWNER) throw new BadRequestException('Owner role cannot be changed here');
    if (actorRole !== CommunityMemberRole.OWNER && (target.role === CommunityMemberRole.ADMIN || role === 'ADMIN')) {
      throw new ForbiddenException('Only the community owner can manage administrators');
    }
    await this.prisma.communityMembership.update({
      where: { communityId_userId: { communityId, userId: memberId } },
      data: { role: role as CommunityMemberRole },
    });
    return { role };
  }

  async removeMember(userId: string, communityId: string, memberId: string) {
    const actorRole = await this.requireManager(userId, communityId);
    const target = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId: memberId } }, select: { role: true },
    });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === CommunityMemberRole.OWNER) throw new BadRequestException('Owner cannot be removed');
    if (actorRole !== CommunityMemberRole.OWNER && target.role === CommunityMemberRole.ADMIN) {
      throw new ForbiddenException('Only the community owner can remove administrators');
    }
    await this.prisma.communityMembership.delete({ where: { communityId_userId: { communityId, userId: memberId } } });
    return { success: true };
  }

  private async requireCommunityAccess(userId: string, communityId: string) {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId }, select: { id: true, ownerId: true, visibility: true },
    });
    if (!community) throw new NotFoundException('Community not found');
    const blocked = await this.prisma.userBlock.findFirst({
      where: { OR: [{ blockerId: userId, blockedId: community.ownerId }, { blockerId: community.ownerId, blockedId: userId }] },
      select: { id: true },
    });
    if (blocked) throw new NotFoundException('Community not found');
    if (community.visibility === CommunityVisibility.PRIVATE) {
      const membership = await this.prisma.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } }, select: { status: true },
      });
      if (membership?.status !== CommunityMemberStatus.ACTIVE) throw new NotFoundException('Community not found');
    }
  }

  async createPost(userId: string, communityId: string, content: string) {
    await this.requireCommunityAccess(userId, communityId);
    const membership = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId } }, select: { status: true },
    });
    if (membership?.status !== CommunityMemberStatus.ACTIVE) {
      throw new ForbiddenException('Active community membership required to publish');
    }
    return this.prisma.communityPost.create({
      data: { communityId, authorId: userId, content: content.trim() },
      select: { id: true, communityId: true, content: true, createdAt: true,
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
  }

  async deletePost(userId: string, communityId: string, postId: string) {
    await this.requireCommunityAccess(userId, communityId);
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, communityId },
      select: { id: true, authorId: true },
    });
    if (!post) throw new NotFoundException('Community post not found');
    if (post.authorId !== userId) {
      const membership = await this.prisma.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } },
        select: { role: true, status: true },
      });
      const canModerate = membership?.status === CommunityMemberStatus.ACTIVE &&
        ([CommunityMemberRole.OWNER, CommunityMemberRole.ADMIN, CommunityMemberRole.MODERATOR] as CommunityMemberRole[]).includes(membership.role);
      if (!canModerate) throw new ForbiddenException('Only the author or community moderators can delete this post');
    }
    await this.prisma.communityPost.delete({ where: { id: postId } });
    return { success: true };
  }

  async createComment(userId: string, communityId: string, postId: string, content: string, parentId?: string) {
    await this.requireCommunityAccess(userId, communityId);
    const membership = await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId } }, select: { status: true },
    });
    if (membership?.status !== CommunityMemberStatus.ACTIVE) {
      throw new ForbiddenException('Active community membership required to comment');
    }
    const post = await this.prisma.communityPost.findFirst({ where: { id: postId, communityId }, select: { id: true, authorId: true } });
    if (!post) throw new NotFoundException('Community post not found');
    const postAuthorBlocked = await this.prisma.userBlock.findFirst({
      where: { OR: [{ blockerId: userId, blockedId: post.authorId }, { blockerId: post.authorId, blockedId: userId }] },
      select: { id: true },
    });
    if (postAuthorBlocked) throw new NotFoundException('Community post not found');
    if (parentId) {
      const parent = await this.prisma.communityComment.findFirst({
        where: { id: parentId, postId, status: 'PUBLISHED' }, select: { id: true },
      });
      if (!parent) throw new NotFoundException('Parent comment not found');
    }
    return this.prisma.communityComment.create({
      data: { postId, authorId: userId, content: content.trim(), parentId: parentId ?? null },
      select: { id: true, postId: true, parentId: true, content: true, createdAt: true,
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
  }

  async listComments(userId: string, communityId: string, postId: string, query: CommunityQueryDto) {
    const blockedUserIds = await this.blockedUserIds(userId);
    await this.requireCommunityAccess(userId, communityId);
    const post = await this.prisma.communityPost.findFirst({ where: { id: postId, communityId }, select: { id: true } });
    if (!post) throw new NotFoundException('Community post not found');
    const rows = await this.prisma.communityComment.findMany({
      where: { postId, status: 'PUBLISHED', authorId: { notIn: blockedUserIds } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, postId: true, parentId: true, content: true, createdAt: true,
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async deleteComment(userId: string, communityId: string, commentId: string) {
    await this.requireCommunityAccess(userId, communityId);
    const comment = await this.prisma.communityComment.findFirst({
      where: { id: commentId, post: { communityId } }, select: { id: true, authorId: true },
    });
    if (!comment) throw new NotFoundException('Community comment not found');
    if (comment.authorId !== userId) {
      const membership = await this.prisma.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } }, select: { role: true, status: true },
      });
      const canModerate = membership?.status === CommunityMemberStatus.ACTIVE &&
        ([CommunityMemberRole.OWNER, CommunityMemberRole.ADMIN, CommunityMemberRole.MODERATOR] as CommunityMemberRole[]).includes(membership.role);
      if (!canModerate) throw new ForbiddenException('Only the author or community moderators can delete this comment');
    }
    await this.prisma.communityComment.delete({ where: { id: commentId } });
    return { success: true };
  }

  async listPosts(userId: string, communityId: string, query: CommunityQueryDto) {
    const blockedUserIds = await this.blockedUserIds(userId);
    await this.requireCommunityAccess(userId, communityId);
    const rows = await this.prisma.communityPost.findMany({
      where: { communityId, authorId: { notIn: blockedUserIds } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, communityId: true, content: true, createdAt: true,
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }
}
