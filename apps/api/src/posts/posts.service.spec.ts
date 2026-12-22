import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PostsService } from './posts.service';

describe('PostsService', () => {
  const prisma = {
    mediaAsset: { findFirst: jest.fn() },
    post: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    comment: { findFirst: jest.fn(), create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    postReaction: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    postView: { create: jest.fn() },
    contentSafetyFlag: { create: jest.fn() },
    follow: { findMany: jest.fn(), findUnique: jest.fn() },
    userBlock: { findFirst: jest.fn(), findMany: jest.fn() },
  };
  const service = new PostsService(prisma as any);

  beforeEach(() => { jest.clearAllMocks(); prisma.userBlock.findFirst.mockResolvedValue(null); prisma.userBlock.findMany.mockResolvedValue([]); });

  it('rejects an empty post', async () => {
    await expect(service.createPost('user-1', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires media to be ready and owned by the author', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue(null);
    await expect(service.createPost('user-1', { mediaAssetId: 'asset-1' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('rejects replies to comments on another post', async () => {
    prisma.post.findFirst.mockResolvedValue({ id: 'post-1', authorId: 'user-1', visibility: 'PUBLIC' });
    prisma.comment.findFirst.mockResolvedValue(null);
    await expect(service.createComment('user-1', 'post-1', { content: 'reply', parentId: 'comment-other' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('prevents another account from deleting a post', async () => {
    prisma.post.findUnique.mockResolvedValue({ id: 'post-1', authorId: 'owner' });
    await expect(service.deletePost('stranger', 'post-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.post.update).not.toHaveBeenCalled();
  });

  it('hides a post when either account has blocked the other', async () => {
    prisma.post.findFirst
      .mockResolvedValueOnce({ id: 'post-1', authorId: 'creator', visibility: 'PUBLIC', author: { visibility: 'PUBLIC' } })
      .mockResolvedValueOnce({ authorId: 'creator', visibility: 'PUBLIC', author: { visibility: 'PUBLIC' } });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-id' });
    await expect(service.getPost('viewer', 'post-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides follower-only posts from non-followers', async () => {
    prisma.post.findFirst
      .mockResolvedValueOnce({ id: 'post-1', authorId: 'creator', visibility: 'FOLLOWERS', author: { visibility: 'PUBLIC' } })
      .mockResolvedValueOnce({ authorId: 'creator', visibility: 'FOLLOWERS', author: { visibility: 'PUBLIC' } });
    prisma.follow.findUnique.mockResolvedValue(null);
    await expect(service.getPost('stranger', 'post-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows an accepted follower to view a follower-only post', async () => {
    prisma.post.findFirst
      .mockResolvedValueOnce({ id: 'post-1', authorId: 'creator', visibility: 'FOLLOWERS', author: { id: 'creator', username: 'creator', displayName: 'Creator', avatarUrl: null }, mediaAsset: null, _count: { comments: 0, reactions: 0 } })
      .mockResolvedValueOnce({ authorId: 'creator', visibility: 'FOLLOWERS', author: { visibility: 'PUBLIC' } });
    prisma.follow.findUnique.mockResolvedValue({ status: 'ACCEPTED' });
    await expect(service.getPost('follower', 'post-1')).resolves.toMatchObject({ id: 'post-1' });
  });

  it('creates a text post with default public visibility', async () => {
    prisma.post.create.mockResolvedValue({ id: 'post-1', content: 'Hello' });
    await expect(service.createPost('user-1', { content: ' Hello ' })).resolves.toMatchObject({ id: 'post-1' });
    expect(prisma.post.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ authorId: 'user-1', content: 'Hello', visibility: 'PUBLIC' }),
    }));
  });
  it('records a unique daily view for another creator post', async () => {
    jest.spyOn(service, 'getPost').mockResolvedValue({ author: { id: 'creator-id' } } as never);
    prisma.postView.create.mockResolvedValue({});
    await expect(service.recordView('viewer-id', 'post-id')).resolves.toEqual({ recorded: true });
    expect(prisma.postView.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ postId: 'post-id', viewerId: 'viewer-id', day: expect.any(Date) }),
    }));
  });

  it('does not count the creator viewing their own post', async () => {
    jest.spyOn(service, 'getPost').mockResolvedValue({ author: { id: 'viewer-id' } } as never);
    await expect(service.recordView('viewer-id', 'post-id')).resolves.toMatchObject({ recorded: false, reason: 'OWN_POST' });
    expect(prisma.postView.create).not.toHaveBeenCalled();
  });

  it('deduplicates repeat views on the same UTC day', async () => {
    jest.spyOn(service, 'getPost').mockResolvedValue({ author: { id: 'creator-id' } } as never);
    prisma.postView.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.recordView('viewer-id', 'post-id')).resolves.toMatchObject({ recorded: false, reason: 'ALREADY_COUNTED_TODAY' });
  });

});
