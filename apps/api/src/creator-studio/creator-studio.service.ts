import { Injectable, NotFoundException } from '@nestjs/common';
import { CommentStatus, FollowStatus, PostStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class CreatorStudioService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        _count: {
          select: {
            followers: { where: { status: FollowStatus.ACCEPTED } },
            following: { where: { status: FollowStatus.ACCEPTED } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('Creator account not found');

    const posts = await this.prisma.post.findMany({
      where: { authorId: userId, status: PostStatus.PUBLISHED },
      take: 20,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        content: true,
        visibility: true,
        createdAt: true,
        mediaAsset: { select: { id: true, kind: true, status: true } },
        _count: {
          select: {
            reactions: true,
            comments: { where: { status: CommentStatus.PUBLISHED } },
            views: true,
          },
        },
      },
    });
    const trendStart = new Date();
    trendStart.setUTCHours(0, 0, 0, 0);
    trendStart.setUTCDate(trendStart.getUTCDate() - 29);
    const [publishedPosts, totalLikes, totalComments, totalViews, viewsByDay] = await Promise.all([
      this.prisma.post.count({ where: { authorId: userId, status: PostStatus.PUBLISHED } }),
      this.prisma.postReaction.count({ where: { post: { authorId: userId, status: PostStatus.PUBLISHED } } }),
      this.prisma.comment.count({ where: { post: { authorId: userId, status: PostStatus.PUBLISHED }, status: CommentStatus.PUBLISHED } }),
      this.prisma.postView.count({ where: { post: { authorId: userId, status: PostStatus.PUBLISHED } } }),
      this.prisma.postView.groupBy({
        by: ['day'],
        where: { post: { authorId: userId, status: PostStatus.PUBLISHED }, day: { gte: trendStart } },
        _count: { _all: true },
        orderBy: { day: 'asc' },
      }),
    ]);

    return {
      creator: { id: user.id, username: user.username, displayName: user.displayName },
      audience: { followers: user._count.followers, following: user._count.following },
      content: { publishedPosts, totalLikes, totalComments, totalViews },
      recentPosts: posts,
      viewsByDay: viewsByDay.map((entry) => ({ day: entry.day, views: entry._count._all })),
      metricsNote: 'Views count unique viewers per post per UTC day. Revenue is not tracked yet; no estimated values are shown.',
    };
  }
}
