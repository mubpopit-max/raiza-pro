import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SocialService } from './social.service';

describe('SocialService', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    follow: { findUnique: jest.fn(), create: jest.fn(), deleteMany: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
  };
  const service = new SocialService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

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

  it('only accepts a pending request addressed to the current account', async () => {
    prisma.follow.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.respondToFollowRequest('target', 'someone-else', true)).rejects.toBeInstanceOf(NotFoundException);
  });
});
