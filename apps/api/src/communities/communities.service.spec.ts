import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommunityMemberStatus, CommunityVisibility } from '@prisma/client';
import { CommunitiesService } from './communities.service';

describe('CommunitiesService discussions', () => {
  const prisma = {
    community: { findUnique: jest.fn() },
    communityMembership: { findUnique: jest.fn() },
    communityPost: { create: jest.fn(), findMany: jest.fn() },
  };
  let service: CommunitiesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CommunitiesService(prisma as never);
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
      where: { communityId: 'private-1' }, take: 3,
    }));
  });
});
