import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SocialService } from './social.service';

describe('SocialService', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    post: { findMany: jest.fn() },
    follow: { findUnique: jest.fn(), create: jest.fn(), deleteMany: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    userBlock: { findFirst: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new SocialService(prisma as any);

  beforeEach(() => { jest.clearAllMocks(); prisma.userBlock.findFirst.mockResolvedValue(null); });

  it('rejects following an account that has blocked the viewer or was blocked by the viewer', async () => {
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-id' });
    await expect(service.follow('viewer', 'target')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects following yourself', async () => {
    await expect(service.follow('same-id', 'same-id')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a pending request for a private account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'private-user', visibility: 'PRIVATE' });
    prisma.follow.findUnique.mockResolvedValue(null);
    prisma.follow.create.mockResolvedValue({ status: 'PENDING' });
    await expect(service.follow('viewer', 'private-user')).resolves.toEqual({ status: 'PENDING', alreadyExists: false });
  });

  it('creates an accepted follow for a public account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'public-user', visibility: 'PUBLIC' });
    prisma.follow.findUnique.mockResolvedValue(null);
    prisma.follow.create.mockResolvedValue({ status: 'ACCEPTED' });
    await expect(service.follow('viewer', 'public-user')).resolves.toEqual({ status: 'ACCEPTED', alreadyExists: false });
  });

  it('does not reveal a private profile to a non-follower', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'private-user', visibility: 'PRIVATE',
      _count: { followers: 1, following: 1, posts: 0 },
    });
    prisma.follow.findUnique.mockResolvedValue(null);
    await expect(service.getProfile('viewer', 'private-user')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns a paginated public profile timeline with safe age filtering', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'creator', visibility: 'PUBLIC' });
    prisma.post.findMany.mockResolvedValue([
      { id: 'post-2' }, { id: 'post-1' }, { id: 'post-extra' },
    ]);
    const result = await service.listProfilePosts('viewer', 'creator', { limit: 2 } as never);
    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe('post-1');
    expect(prisma.post.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { authorId: 'creator', status: 'PUBLISHED', ageRating: 'ALL_AGES' },
      take: 3,
    }));
  });

  it('does not expose private profile posts to non-followers', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'private-creator', visibility: 'PRIVATE' });
    prisma.follow.findUnique.mockResolvedValue(null);
    await expect(service.listProfilePosts('viewer', 'private-creator', { limit: 20 } as never))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.post.findMany).not.toHaveBeenCalled();
  });

  it('does not expose profile posts across a blocked relationship', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'creator', visibility: 'PUBLIC' });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
    await expect(service.listProfilePosts('viewer', 'creator', { limit: 20 } as never))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.post.findMany).not.toHaveBeenCalled();
  });

  it('creates a block and removes both follow directions atomically', async () => {
    const tx = {
      userBlock: { upsert: jest.fn().mockResolvedValue({}) },
      follow: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    prisma.user.findUnique.mockResolvedValue({ id: 'target' });
    prisma.$transaction.mockImplementation(async (callback: (value: any) => Promise<any>) => callback(tx));
    await expect(service.blockUser('viewer', 'target')).resolves.toEqual({ success: true, blocked: true });
    expect(tx.userBlock.upsert).toHaveBeenCalled();
    expect(tx.follow.deleteMany).toHaveBeenCalled();
  });

  it('does not reveal a blocked profile', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'target', visibility: 'PUBLIC',
      _count: { followers: 0, following: 0, posts: 0 },
    });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-id' });
    await expect(service.getProfile('viewer', 'target')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('only accepts a pending request addressed to the current account', async () => {
    prisma.follow.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.respondToFollowRequest('target', 'someone-else', true)).rejects.toBeInstanceOf(NotFoundException);
  });
});
