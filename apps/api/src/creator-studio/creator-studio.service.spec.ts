import { NotFoundException } from '@nestjs/common';
import { CreatorStudioService } from './creator-studio.service';

describe('CreatorStudioService', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    post: { findMany: jest.fn(), count: jest.fn() },
    postReaction: { count: jest.fn() },
    comment: { count: jest.fn() },
    postView: { count: jest.fn(), groupBy: jest.fn() },
  };
  let service: CreatorStudioService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CreatorStudioService(prisma as never);
    prisma.user.findUnique.mockResolvedValue({
      id: 'creator-1',
      username: 'creator',
      displayName: 'Creator',
      _count: { followers: 12, following: 4 },
    });
    prisma.post.findMany.mockResolvedValue([
      { id: 'post-1', content: 'Hello', _count: { reactions: 3, comments: 2, views: 8 } },
    ]);
    prisma.post.count.mockResolvedValue(1);
    prisma.postReaction.count.mockResolvedValue(3);
    prisma.comment.count.mockResolvedValue(2);
    prisma.postView.count.mockResolvedValue(8);
    prisma.postView.groupBy.mockResolvedValue([
      { day: new Date('2026-12-22T00:00:00.000Z'), _count: { _all: 5 } },
      { day: new Date('2026-12-23T00:00:00.000Z'), _count: { _all: 3 } },
    ]);
  });

  it('returns creator totals and actual daily view aggregates', async () => {
    const result = await service.overview('creator-1');
    expect(result).toMatchObject({
      creator: { id: 'creator-1', username: 'creator', displayName: 'Creator' },
      audience: { followers: 12, following: 4 },
      content: { publishedPosts: 1, totalLikes: 3, totalComments: 2, totalViews: 8 },
      viewsByDay: [
        { day: new Date('2026-12-22T00:00:00.000Z'), views: 5 },
        { day: new Date('2026-12-23T00:00:00.000Z'), views: 3 },
      ],
    });
    expect(prisma.postView.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      by: ['day'],
      where: expect.objectContaining({
        post: { authorId: 'creator-1', status: 'PUBLISHED' },
        day: { gte: expect.any(Date) },
      }),
      orderBy: { day: 'asc' },
    }));
  });

  it('does not fabricate daily views when there are no recorded views', async () => {
    prisma.postView.groupBy.mockResolvedValue([]);
    const result = await service.overview('creator-1');
    expect(result.viewsByDay).toEqual([]);
    expect(result.content.totalViews).toBe(8);
  });

  it('does not expose analytics for a missing creator', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.overview('missing-user')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.postView.groupBy).not.toHaveBeenCalled();
  });
});
