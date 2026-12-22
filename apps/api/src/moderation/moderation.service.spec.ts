import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ModerationService } from './moderation.service';

describe('ModerationService', () => {
  const tx = {
    post: { update: jest.fn() },
    comment: { update: jest.fn() },
    user: { findUnique: jest.fn(), update: jest.fn() },
    refreshSession: { updateMany: jest.fn() },
    report: { update: jest.fn() },
    moderationLog: { create: jest.fn() },
  };
  const prisma = {
    post: { findUnique: jest.fn() },
    comment: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    report: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    $transaction: jest.fn(async (callback: (client: typeof tx) => Promise<void>) => callback(tx)),
  };
  const service = new ModerationService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects reports against the reporter own account', async () => {
    await expect(service.createReport('same-id', { targetType: 'USER', targetId: 'same-id', reason: 'OTHER' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a report for a published comment with normalized details', async () => {
    prisma.comment.findUnique.mockResolvedValue({ authorId: 'author-1', status: 'PUBLISHED' });
    prisma.report.create.mockResolvedValue({ id: 'report-1', targetType: 'COMMENT', targetId: 'comment-1', reason: 'SPAM', status: 'OPEN' });
    await expect(service.createReport('reporter-1', {
      targetType: 'COMMENT', targetId: 'comment-1', reason: 'SPAM', details: '  repeated spam  ',
    })).resolves.toMatchObject({ id: 'report-1', status: 'OPEN' });
    expect(prisma.report.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ reporterId: 'reporter-1', targetId: 'comment-1', details: 'repeated spam' }),
    }));
  });

  it('rejects reports for comments that are not published', async () => {
    prisma.comment.findUnique.mockResolvedValue({ authorId: 'author-1', status: 'HIDDEN' });
    await expect(service.createReport('reporter-1', {
      targetType: 'COMMENT', targetId: 'comment-1', reason: 'SPAM',
    })).rejects.toMatchObject({ status: 404 });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('creates a report for an existing account but rejects a missing account', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'target-1' });
    prisma.report.create.mockResolvedValueOnce({ id: 'report-2', targetType: 'USER', targetId: 'target-1', status: 'OPEN' });
    await expect(service.createReport('reporter-1', {
      targetType: 'USER', targetId: 'target-1', reason: 'HARASSMENT',
    })).resolves.toMatchObject({ id: 'report-2' });
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.createReport('reporter-1', {
      targetType: 'USER', targetId: 'missing-user', reason: 'OTHER',
    })).rejects.toMatchObject({ status: 404 });
  });

  it('does not let ordinary users access the moderation queue', async () => {
    await expect(service.listQueue('USER', { limit: 20 })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('atomically claims an open report for one moderator', async () => {
    prisma.report.findUnique.mockResolvedValue({ id: 'report-1', status: 'OPEN', reviewerId: null });
    prisma.report.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.claim('MODERATOR', 'moderator-1', 'report-1')).resolves.toMatchObject({ status: 'REVIEWING' });
    expect(prisma.report.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'report-1', status: 'OPEN', reviewerId: null },
    }));
  });

  it('rejects moderation actions that do not match the report target', async () => {
    prisma.report.findUnique.mockResolvedValue({ id: 'report-1', targetType: 'USER', targetId: 'user-2', status: 'OPEN' });
    await expect(service.decide('MODERATOR', 'moderator-1', 'report-1', { action: 'HIDE_POST' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('suspends the reported user and revokes their sessions', async () => {
    prisma.report.findUnique.mockResolvedValue({ id: 'report-1', targetType: 'USER', targetId: 'user-2', status: 'OPEN' });
    tx.user.findUnique.mockResolvedValue({ role: 'USER', status: 'ACTIVE' });
    await expect(service.decide('ADMIN', 'admin-1', 'report-1', { action: 'SUSPEND_USER', note: 'Confirmed abuse' }))
      .resolves.toMatchObject({ status: 'RESOLVED' });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: 'user-2' }, data: { status: 'SUSPENDED' } });
    expect(tx.refreshSession.updateMany).toHaveBeenCalled();
    expect(tx.moderationLog.create).toHaveBeenCalled();
  });
});
