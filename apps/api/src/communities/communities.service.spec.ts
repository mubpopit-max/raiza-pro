import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommunityMemberStatus, CommunityVisibility } from '@prisma/client';
import { CommunitiesService } from './communities.service';

describe('CommunitiesService discussions', () => {
  const prisma = {
    community: { findUnique: jest.fn() },
    userBlock: { findFirst: jest.fn(), findMany: jest.fn() },
    communityMembership: { findUnique: jest.fn(), findMany: jest.fn() },
    communityPost: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), delete: jest.fn() },
    communityComment: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), delete: jest.fn() },
  };
  let service: CommunitiesService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.userBlock.findFirst.mockResolvedValue(null);
    prisma.userBlock.findMany.mockResolvedValue([]);
    service = new CommunitiesService(prisma as never);
  });

  it('returns pending join requests to community managers with cursor pagination', async () => {
    prisma.communityMembership.findUnique.mockResolvedValue({ role: 'OWNER', status: CommunityMemberStatus.ACTIVE });
    prisma.communityMembership.findMany.mockResolvedValue([
      { id: 'request-2', userId: 'user-2', user: { id: 'user-2', username: 'two' } },
      { id: 'request-1', userId: 'user-1', user: { id: 'user-1', username: 'one' } },
      { id: 'request-0', userId: 'user-0', user: { id: 'user-0', username: 'zero' } },
    ]);

    const result = await service.listJoinRequests('owner-1', 'community-1', { limit: 2 } as never);

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe('request-1');
    expect(prisma.communityMembership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ communityId: 'community-1', status: CommunityMemberStatus.PENDING }),
      take: 3,
    }));
  });

  it('denies pending join request access to ordinary members', async () => {
    prisma.communityMembership.findUnique.mockResolvedValue({ role: 'MEMBER', status: CommunityMemberStatus.ACTIVE });
    await expect(service.listJoinRequests('member-1', 'community-1', { limit: 20 } as never))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityMembership.findMany).not.toHaveBeenCalled();
  });

  it('hides a community from users blocked by its owner', async () => {
    prisma.community.findUnique.mockResolvedValue({
      id: 'community-1', ownerId: 'owner-1', visibility: CommunityVisibility.PUBLIC,
    });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
    await expect(service.listPosts('viewer-1', 'community-1', { limit: 20 } as never))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.communityPost.findMany).not.toHaveBeenCalled();
  });

  it('allows an active member to publish a discussion post', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityMembership.findUnique.mockResolvedValue({ status: CommunityMemberStatus.ACTIVE });
    prisma.communityPost.create.mockResolvedValue({ id: 'post-1', content: 'Hello community' });

    const result = await service.createPost('user-1', 'community-1', '  Hello community  ');

    expect(result).toEqual({ id: 'post-1', content: 'Hello community' });
    expect(prisma.communityPost.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { communityId: 'community-1', authorId: 'user-1', content: 'Hello community' },
    }));
  });

  it('does not allow a non-member to publish in a public community', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityMembership.findUnique.mockResolvedValue(null);

    await expect(service.createPost('user-2', 'community-1', 'Post')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityPost.create).not.toHaveBeenCalled();
  });

  it('hides private community discussions from non-members', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'private-1', visibility: CommunityVisibility.PRIVATE });
    prisma.communityMembership.findUnique.mockResolvedValue({ status: CommunityMemberStatus.PENDING });

    await expect(service.listPosts('outsider', 'private-1', { limit: 20 } as never))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.communityPost.findMany).not.toHaveBeenCalled();
  });

  it('allows an author to delete their own community post', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityPost.findFirst.mockResolvedValue({ id: 'post-1', authorId: 'author-1' });
    prisma.communityPost.delete.mockResolvedValue({ id: 'post-1' });

    await expect(service.deletePost('author-1', 'community-1', 'post-1')).resolves.toEqual({ success: true });
    expect(prisma.communityPost.delete).toHaveBeenCalledWith({ where: { id: 'post-1' } });
  });

  it('prevents unrelated members from deleting another member post', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityPost.findFirst.mockResolvedValue({ id: 'post-1', authorId: 'author-1' });
    prisma.communityMembership.findUnique.mockResolvedValue({ role: 'MEMBER', status: CommunityMemberStatus.ACTIVE });

    await expect(service.deletePost('other-user', 'community-1', 'post-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityPost.delete).not.toHaveBeenCalled();
  });

  it('allows active members to create top-level comments and replies', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityMembership.findUnique.mockResolvedValue({ status: CommunityMemberStatus.ACTIVE });
    prisma.communityPost.findFirst.mockResolvedValue({ id: 'post-1' });
    prisma.communityComment.findFirst.mockResolvedValue({ id: 'parent-1' });
    prisma.communityComment.create.mockResolvedValue({ id: 'reply-1', parentId: 'parent-1', content: 'Reply' });

    const result = await service.createComment('member-1', 'community-1', 'post-1', ' Reply ', 'parent-1');

    expect(result).toEqual({ id: 'reply-1', parentId: 'parent-1', content: 'Reply' });
    expect(prisma.communityComment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { postId: 'post-1', authorId: 'member-1', content: 'Reply', parentId: 'parent-1' },
    }));
  });

  it('rejects comments from non-members even in public communities', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityMembership.findUnique.mockResolvedValue(null);

    await expect(service.createComment('outsider', 'community-1', 'post-1', 'Comment'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityComment.create).not.toHaveBeenCalled();
  });

  it('rejects replies whose parent comment belongs to another post or is hidden', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityMembership.findUnique.mockResolvedValue({ status: CommunityMemberStatus.ACTIVE });
    prisma.communityPost.findFirst.mockResolvedValue({ id: 'post-1' });
    prisma.communityComment.findFirst.mockResolvedValue(null);

    await expect(service.createComment('member-1', 'community-1', 'post-1', 'Reply', 'foreign-parent'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.communityComment.create).not.toHaveBeenCalled();
  });

  it('allows authors to delete their own community comments', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'community-1', visibility: CommunityVisibility.PUBLIC });
    prisma.communityComment.findFirst.mockResolvedValue({ id: 'comment-1', authorId: 'author-1' });
    prisma.communityComment.delete.mockResolvedValue({ id: 'comment-1' });

    await expect(service.deleteComment('author-1', 'community-1', 'comment-1')).resolves.toEqual({ success: true });
    expect(prisma.communityComment.delete).toHaveBeenCalledWith({ where: { id: 'comment-1' } });
  });

  it('filters posts by accounts blocked in either direction', async () => {
    prisma.community.findUnique.mockResolvedValue({
      id: 'community-1', ownerId: 'owner-1', visibility: CommunityVisibility.PUBLIC,
    });
    prisma.userBlock.findMany.mockResolvedValue([{ blockerId: 'viewer-1', blockedId: 'author-2' }]);
    prisma.communityPost.findMany.mockResolvedValue([]);
    await service.listPosts('viewer-1', 'community-1', { limit: 20 } as never);
    expect(prisma.communityPost.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { communityId: 'community-1', authorId: { notIn: ['author-2'] } },
    }));
  });

  it('returns a cursor-paginated discussion feed to an active private-community member', async () => {
    prisma.community.findUnique.mockResolvedValue({ id: 'private-1', visibility: CommunityVisibility.PRIVATE });
    prisma.communityMembership.findUnique.mockResolvedValue({ status: CommunityMemberStatus.ACTIVE });
    prisma.communityPost.findMany.mockResolvedValue([
      { id: 'post-2', content: 'Second' },
      { id: 'post-1', content: 'First' },
      { id: 'post-0', content: 'Extra row' },
    ]);

    const result = await service.listPosts('member', 'private-1', { limit: 2 } as never);

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe('post-1');
    expect(prisma.communityPost.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ communityId: 'private-1' }), take: 3,
    }));
  });
});
