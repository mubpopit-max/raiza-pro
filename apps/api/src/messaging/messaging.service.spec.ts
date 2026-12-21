import { NotFoundException, BadRequestException } from '@nestjs/common';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  const prisma = {
    user: { findFirst: jest.fn(), findMany: jest.fn() },
    conversation: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    conversationMember: { findUnique: jest.fn(), update: jest.fn() },
    message: { findMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: MessagingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MessagingService(prisma as never);
  });

  it('rejects a direct conversation with oneself', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'user-1' });
    await expect(service.createDirect('user-1', { username: 'person' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it('reuses an existing direct conversation', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'user-2' });
    prisma.conversation.findUnique.mockResolvedValue({ id: 'conversation-1', type: 'DIRECT', createdAt: new Date() });
    const result = await service.createDirect('user-1', { username: 'person' });
    expect(result).toMatchObject({ id: 'conversation-1', alreadyExists: true });
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it('creates a group with the creator as owner and active members', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'member-2', username: 'friend' }]);
    prisma.conversation.create.mockResolvedValue({ id: 'group-1', type: 'GROUP', title: 'Friends' });
    const result = await service.createGroup('owner-id', { title: 'Friends', memberUsernames: ['friend'] });
    expect(result).toMatchObject({ id: 'group-1', type: 'GROUP' });
    expect(prisma.conversation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        members: { create: [
          { userId: 'owner-id', role: 'OWNER' },
          { userId: 'member-2', role: 'MEMBER' },
        ] },
      }),
    }));
  });

  it('does not disclose messages to a non-member', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue(null);
    await expect(service.listMessages('stranger', 'conversation-1', { limit: 20 }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });

  it('sends messages only after checking conversation membership', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback({
      ...prisma,
      message: { ...prisma.message, create: jest.fn().mockResolvedValue({ id: 'message-1', content: 'Hello' }) },
      conversation: { ...prisma.conversation, update: jest.fn().mockResolvedValue({}) },
    }));
    await expect(service.sendMessage('user-1', 'conversation-1', { content: ' Hello ' }))
      .resolves.toMatchObject({ id: 'message-1', content: 'Hello' });
    expect(prisma.conversationMember.findUnique).toHaveBeenCalled();
  });
});
