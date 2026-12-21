import { Injectable } from '@nestjs/common';
import { PostStatus, PostVisibility, ProfileVisibility, CommunityVisibility, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';

@Injectable()
export class DiscoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async search(query: DiscoveryQueryDto) {
    const term = query.q.trim();
    const contains = { contains: term, mode: 'insensitive' as const };
    const [users, posts, communities] = await Promise.all([
      this.prisma.user.findMany({
        where: {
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
          visibility: PostVisibility.PUBLIC,
          content: contains,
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
