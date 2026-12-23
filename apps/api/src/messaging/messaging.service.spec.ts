import { NotFoundException, BadRequestException } from '@nestjs/common';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  const prisma = {
    user: { findFirst: jest.fn(), findMany: jest.fn() },
    conversation: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    conversationMember: { findUnique: jest.fn(), update: jest.fn() },
    userBlock: { findFirst: jest.fn() },
    message: { findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn(), findFirst: jest.fn() },
    messageReaction: { groupBy: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: MessagingService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.userBlock.findFirst.mockResolvedValue(null);
    prisma.messageReaction.groupBy.mockResolvedValue([]);
    prisma.messageReaction.findMany.mockResolvedValue([]);
    service = new MessagingService(prisma as never);
  });

  it('rejects a direct conversation with oneself', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'user-1' });
    await expect(service.createDirect('user-1', { username: 'person' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it('rejects direct conversations across a blocked relationship', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'user-2' });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
    await expect(service.createDirect('user-1', { username: 'person' })).rejects.toBeInstanceOf(NotFoundException);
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

  it('returns read receipt counts based on each recipient lastReadAt', async () => {
    const sentAt = new Date('2026-12-23T08:00:00.000Z');
    prisma.conversationMember.findUnique.mockResolvedValue({
      id: 'member-1',
      conversation: {
        type: 'GROUP',
        members: [
          { userId: 'user-1', lastReadAt: null },
          { userId: 'user-2', lastReadAt: new Date('2026-12-23T08:01:00.000Z') },
          { userId: 'user-3', lastReadAt: new Date('2026-12-23T07:59:00.000Z') },
        ],
      },
    });
    prisma.message.findMany.mockResolvedValue([
      { id: 'message-1', content: 'Hello', createdAt: sentAt, senderId: 'user-1', sender: { id: 'user-1' } },
    ]);

    const result = await service.listMessages('user-1', 'conversation-1', { limit: 20 });

    expect(result.items[0]).toMatchObject({ id: 'message-1', readByCount: 1, recipientCount: 2 });
  });


  it('aggregates message reactions and marks the current user reaction', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({
      id: 'member-1',
      conversation: { type: 'GROUP', members: [{ userId: 'user-1', lastReadAt: null }] },
    });
    prisma.message.findMany.mockResolvedValue([
      { id: 'message-1', content: 'Hello', createdAt: new Date(), senderId: 'user-2', sender: { id: 'user-2' } },
    ]);
    prisma.messageReaction.groupBy.mockResolvedValue([
      { messageId: 'message-1', emoji: '👍', _count: { _all: 3 } },
    ]);
    prisma.messageReaction.findMany.mockResolvedValue([{ messageId: 'message-1', emoji: '👍' }]);
    const result = await service.listMessages('user-1', 'conversation-1', { limit: 20 });
    expect(result.items[0].reactions).toEqual([{ emoji: '👍', count: 3, reactedByMe: true }]);
  });

  it('adds a supported reaction for a conversation member', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.findFirst.mockResolvedValue({ id: 'message-1' });
    prisma.messageReaction.findUnique.mockResolvedValue(null);
    prisma.messageReaction.create.mockResolvedValue({ id: 'reaction-1' });
    await expect(service.toggleMessageReaction('user-1', 'conversation-1', 'message-1', '🔥'))
      .resolves.toEqual({ active: true, emoji: '🔥' });
    expect(prisma.messageReaction.create).toHaveBeenCalledWith({ data: { messageId: 'message-1', userId: 'user-1', emoji: '🔥' } });
  });

  it('removes an existing reaction when the same emoji is selected again', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.findFirst.mockResolvedValue({ id: 'message-1' });
    prisma.messageReaction.findUnique.mockResolvedValue({ id: 'reaction-1' });
    await expect(service.toggleMessageReaction('user-1', 'conversation-1', 'message-1', '❤️'))
      .resolves.toEqual({ active: false, emoji: '❤️' });
    expect(prisma.messageReaction.delete).toHaveBeenCalledWith({ where: { id: 'reaction-1' } });
  });

  it('rejects unsupported message reactions', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    await expect(service.toggleMessageReaction('user-1', 'conversation-1', 'message-1', '💣'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.message.findFirst).not.toHaveBeenCalled();
  });

  it('does not allow reactions to messages outside the conversation', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.findFirst.mockResolvedValue(null);
    await expect(service.toggleMessageReaction('user-1', 'conversation-1', 'message-2', '👍'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.messageReaction.create).not.toHaveBeenCalled();
  });

  it('hides an existing direct conversation after either member blocks the other', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({
      id: 'member-1',
      conversation: { type: 'DIRECT', members: [{ userId: 'user-1' }, { userId: 'user-2' }] },
    });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
    await expect(service.listMessages('user-1', 'conversation-1', { limit: 20 })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });

  it('allows authors to edit their own messages only', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.updateMany.mockResolvedValue({ count: 1 });
    prisma.message.findFirst.mockResolvedValue({ id: 'message-1', content: 'Updated', editedAt: new Date() });

    await expect(service.editMessage('user-1', 'conversation-1', 'message-1', { content: ' Updated ' }))
      .resolves.toMatchObject({ id: 'message-1', content: 'Updated' });
    expect(prisma.message.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'message-1', conversationId: 'conversation-1', senderId: 'user-1', deletedAt: null },
      data: expect.objectContaining({ content: 'Updated' }),
    }));
  });

  it('does not allow editing another member message', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.editMessage('user-2', 'conversation-1', 'message-1', { content: 'Hack' }))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('soft-deletes only the sender own message', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.deleteMessage('user-1', 'conversation-1', 'message-1'))
      .resolves.toEqual({ success: true });
    expect(prisma.message.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'message-1', conversationId: 'conversation-1', senderId: 'user-1', deletedAt: null },
      data: expect.objectContaining({ content: '', deletedAt: expect.any(Date) }),
    }));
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

  it('rejects whitespace-only message edits', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    await expect(service.editMessage('user-1', 'conversation-1', 'message-1', { content: '   ' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.message.updateMany).not.toHaveBeenCalled();
  });

  it('does not allow deleting another member message', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.message.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.deleteMessage('user-2', 'conversation-1', 'message-1'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects message edits from non-members before touching the message', async () => {
    prisma.conversationMember.findUnique.mockResolvedValue(null);
    await expect(service.editMessage('stranger', 'conversation-1', 'message-1', { content: 'No access' }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.message.updateMany).not.toHaveBeenCalled();
  });

});
