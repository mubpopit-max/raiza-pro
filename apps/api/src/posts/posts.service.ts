import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AgeAssuranceStatus, AgeBand, CommentStatus, ContentSafetyTargetType, FollowStatus, MediaStatus, PostAgeRating, PostStatus, PostVisibility, ProfileVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { FeedQueryDto } from './dto/feed-query.dto';

const postInclude = {
  author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
  mediaAsset: { select: { id: true, kind: true, status: true, mimeType: true, sizeBytes: true, width: true, height: true, durationMs: true } },
  _count: { select: { comments: { where: { status: CommentStatus.PUBLISHED } }, reactions: true } },
} as const;

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  private serializePost<T extends { mediaAsset: { sizeBytes: bigint } | null }>(post: T) {
    return { ...post, mediaAsset: post.mediaAsset ? { ...post.mediaAsset, sizeBytes: post.mediaAsset.sizeBytes.toString() } : null };
  }

  private async scanContent(authorId: string, targetType: ContentSafetyTargetType, targetId: string, content: string) {
    if (!content.trim()) return;
    const signals: string[] = [];
    const linkCount = (content.match(/https?:\/\/\S+/gi) ?? []).length;
    let score = 0;
    if (linkCount >= 5) { score += 45; signals.push('EXCESSIVE_LINKS'); }
    else if (linkCount >= 3) { score += 25; signals.push('MULTIPLE_LINKS'); }
    if (/(.)\1{15,}/u.test(content)) { score += 20; signals.push('REPEATED_CHARACTER_PATTERN'); }

    const since = new Date(Date.now() - 10 * 60 * 1000);
    const duplicateCount = targetType === ContentSafetyTargetType.POST
      ? await this.prisma.post.count({ where: { authorId, content, id: { not: targetId }, createdAt: { gte: since } } })
      : await this.prisma.comment.count({ where: { authorId, content, id: { not: targetId }, createdAt: { gte: since } } });
    if (duplicateCount > 0) { score += 50; signals.push('REPEATED_RECENT_CONTENT'); }

    if (score < 40) return;
    try {
      await this.prisma.contentSafetyFlag.create({
        data: { authorId, targetType, targetId, score: Math.min(score, 100), signals },
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
    }
  }

  async createPost(userId: string, dto: CreatePostDto) {
    const content = dto.content?.trim() ?? '';
    if (!content && !dto.mediaAssetId) throw new BadRequestException('A post needs text or an uploaded media asset');
    const ageRating = dto.ageRating ?? PostAgeRating.ALL_AGES;
    if (ageRating !== PostAgeRating.ALL_AGES) {
      const age = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageBand: true, ageAssuranceStatus: true } });
      if (!age || age.ageBand === AgeBand.UNKNOWN || age.ageAssuranceStatus === AgeAssuranceStatus.REJECTED) throw new ForbiddenException('Complete age assessment before publishing age-restricted content');
      if (ageRating === PostAgeRating.ADULT_18_PLUS && (age.ageBand !== AgeBand.AGE_18_PLUS || age.ageAssuranceStatus !== AgeAssuranceStatus.VERIFIED)) {
        throw new ForbiddenException('Adult-rated content requires independently verified adult status');
      }
    }
    if (dto.mediaAssetId) {
      const asset = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.mediaAssetId, ownerId: userId, status: MediaStatus.READY },
        select: { id: true },
      });
      if (!asset) throw new BadRequestException('Media asset is not ready or does not belong to this account');
      const attached = await this.prisma.post.findUnique({ where: { mediaAssetId: dto.mediaAssetId }, select: { id: true } });
      if (attached) throw new BadRequestException('Media asset is already attached to a post');
    }
    const post = await this.prisma.post.create({
      data: {
        authorId: userId,
        content,
        mediaAssetId: dto.mediaAssetId,
        visibility: dto.visibility ?? PostVisibility.PUBLIC,
        commentsEnabled: dto.commentsEnabled ?? true,
        ageRating,
      },
      include: postInclude,
    });
    await this.scanContent(userId, ContentSafetyTargetType.POST, post.id, content);
    return this.serializePost(post);
  }

  private async assertCanViewPost(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, status: PostStatus.PUBLISHED },
      select: { authorId: true, visibility: true, ageRating: true, author: { select: { visibility: true } } },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== userId) {
      const blocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: post.authorId },
            { blockerId: post.authorId, blockedId: userId },
          ],
        },
        select: { id: true },
      });
      if (blocked) throw new NotFoundException('Post not found');
    }
    if (post.ageRating && post.ageRating !== PostAgeRating.ALL_AGES) {
      const viewer = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageBand: true, ageAssuranceStatus: true } });
      const teenEligible = (viewer?.ageBand === AgeBand.AGE_13_TO_17 || viewer?.ageBand === AgeBand.AGE_18_PLUS) && viewer?.ageAssuranceStatus !== AgeAssuranceStatus.REJECTED;
      const adultEligible = viewer?.ageBand === AgeBand.AGE_18_PLUS && viewer.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED;
      if (post.ageRating === PostAgeRating.TEEN_13_PLUS && !teenEligible) throw new NotFoundException('Post not found');
      if (post.ageRating === PostAgeRating.ADULT_18_PLUS && !adultEligible) throw new NotFoundException('Post not found');
    }
    if (post.authorId === userId) return;
    if (post.visibility === PostVisibility.PRIVATE) throw new NotFoundException('Post not found');
    const relation = await this.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: userId, followingId: post.authorId } },
      select: { status: true },
    });
    const isFollower = relation?.status === FollowStatus.ACCEPTED;
    if (post.visibility === PostVisibility.FOLLOWERS && !isFollower) throw new NotFoundException('Post not found');
    if (post.author.visibility !== ProfileVisibility.PUBLIC && !isFollower) throw new NotFoundException('Post not found');
  }

  async guestFeed(query: FeedQueryDto) {
    // Guests can browse only public, all-ages, text-only posts. No private,
    // followers-only, age-restricted, or media assets are exposed anonymously.
    const rows = await this.prisma.post.findMany({
      where: {
        status: PostStatus.PUBLISHED,
        visibility: PostVisibility.PUBLIC,
        ageRating: PostAgeRating.ALL_AGES,
        mediaAssetId: null,
        author: { is: { visibility: ProfileVisibility.PUBLIC, status: 'ACTIVE' } },
      },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: postInclude,
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = (hasMore ? rows.slice(0, query.limit ?? 20) : rows).map((post) => this.serializePost(post));
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async feed(userId: string, query: FeedQueryDto) {
    const viewer = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageBand: true, ageAssuranceStatus: true } });
    const allowedRatings: PostAgeRating[] = [PostAgeRating.ALL_AGES];
    if (viewer?.ageBand === AgeBand.AGE_13_TO_17 || viewer?.ageBand === AgeBand.AGE_18_PLUS) allowedRatings.push(PostAgeRating.TEEN_13_PLUS);
    if (viewer?.ageBand === AgeBand.AGE_18_PLUS && viewer.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED) allowedRatings.push(PostAgeRating.ADULT_18_PLUS);
    const blocks = await this.prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedUserIds = blocks.map((block) => block.blockerId === userId ? block.blockedId : block.blockerId);
    const follows = await this.prisma.follow.findMany({
      where: { followerId: userId, status: FollowStatus.ACCEPTED },
      select: { followingId: true },
    });
    const followedIds = follows.map((follow) => follow.followingId);
    const rows = await this.prisma.post.findMany({
      where: {
        status: PostStatus.PUBLISHED,
        authorId: { notIn: blockedUserIds },
        ageRating: { in: allowedRatings },
        OR: [
          { authorId: userId },
          { visibility: PostVisibility.PUBLIC, author: { is: { visibility: ProfileVisibility.PUBLIC } } },
          { visibility: PostVisibility.PUBLIC, authorId: { in: followedIds } },
          { visibility: PostVisibility.FOLLOWERS, authorId: { in: followedIds } },
        ],
      },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: postInclude,
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = (hasMore ? rows.slice(0, query.limit ?? 20) : rows).map((post) => this.serializePost(post));
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async getPost(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({ where: { id: postId, status: PostStatus.PUBLISHED }, include: postInclude });
    if (!post) {
      throw new NotFoundException('Post not found');
    }
    await this.assertCanViewPost(userId, postId);
    return this.serializePost(post);
  }

  async recordView(userId: string, postId: string) {
    const post = await this.getPost(userId, postId);
    if (post.author.id === userId) return { recorded: false, reason: 'OWN_POST' };
    const now = new Date();
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    try {
      await this.prisma.postView.create({
        data: { postId, viewerId: userId, day },
      });
      return { recorded: true };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return { recorded: false, reason: 'ALREADY_COUNTED_TODAY' };
      throw error;
    }
  }

  async deletePost(userId: string, postId: string) {
    const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== userId) throw new ForbiddenException('Only the post author can remove it');
    await this.prisma.post.update({ where: { id: postId }, data: { status: PostStatus.REMOVED } });
    return { success: true };
  }

  async createComment(userId: string, postId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, status: PostStatus.PUBLISHED, commentsEnabled: true },
      select: { id: true, authorId: true, visibility: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    await this.assertCanViewPost(userId, postId);
    if (dto.parentId) {
      const parent = await this.prisma.comment.findFirst({ where: { id: dto.parentId, postId, status: CommentStatus.PUBLISHED }, select: { id: true } });
      if (!parent) throw new BadRequestException('Reply target must belong to the same post');
    }
    const created = await this.prisma.comment.create({
      data: { postId, authorId: userId, parentId: dto.parentId, content: dto.content.trim() },
      include: { author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
    });
    await this.scanContent(userId, ContentSafetyTargetType.COMMENT, created.id, dto.content.trim());
    return created;
  }

  async listComments(userId: string, postId: string, query: FeedQueryDto) {
    await this.getPost(userId, postId);
    const rows = await this.prisma.comment.findMany({
      where: { postId, parentId: null, status: 'PUBLISHED' },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        replies: {
          where: { status: CommentStatus.PUBLISHED },
          take: 5,
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
        },
      },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async deleteComment(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId }, select: { id: true, authorId: true, post: { select: { authorId: true } } } });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== userId && comment.post.authorId !== userId) throw new ForbiddenException('Not allowed to remove this comment');
    await this.prisma.comment.delete({ where: { id: commentId } });
    return { success: true };
  }

  async toggleLike(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, status: PostStatus.PUBLISHED },
      select: { id: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    await this.assertCanViewPost(userId, postId);
    const existing = await this.prisma.postReaction.findUnique({ where: { postId_userId: { postId, userId } } });
    if (existing) {
      await this.prisma.postReaction.delete({ where: { id: existing.id } });
      return { liked: false };
    }
    await this.prisma.postReaction.create({ data: { postId, userId, type: 'LIKE' } });
    return { liked: true };
  }
}
