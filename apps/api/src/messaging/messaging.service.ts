import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConversationMemberRole, ConversationType, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { CreateDirectDto } from './dto/create-direct.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { MessagesQueryDto } from './dto/messages-query.dto';
import { MESSAGE_REACTION_EMOJIS } from './dto/message-reaction.dto';

@Injectable()
export class MessagingService {
  constructor(private readonly prisma: PrismaService) {}

  async assertMember(userId: string, conversationId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: {
        id: true, role: true, lastReadAt: true,
        conversation: { select: { type: true, members: { select: { userId: true, lastReadAt: true } } } },
      },
    });
    if (!member) throw new NotFoundException('Conversation not found');
    if (member.conversation?.type === ConversationType.DIRECT) {
      const other = member.conversation.members.find((entry) => entry.userId !== userId);
      if (other) {
        const blocked = await this.prisma.userBlock.findFirst({
          where: {
            OR: [
              { blockerId: userId, blockedId: other.userId },
              { blockerId: other.userId, blockedId: userId },
            ],
          },
          select: { id: true },
        });
        if (blocked) throw new NotFoundException('Conversation not found');
      }
    }
    return member;
  }

  async createDirect(userId: string, dto: CreateDirectDto) {
    const other = await this.prisma.user.findFirst({
      where: { username: dto.username.toLowerCase(), status: UserStatus.ACTIVE },
      select: { id: true },
    });
    if (!other) throw new NotFoundException('Account not found');
    if (userId === other.id) throw new BadRequestException('Cannot create a direct conversation with yourself');
    const blocked = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: other.id },
          { blockerId: other.id, blockedId: userId },
        ],
      },
      select: { id: true },
    });
    if (blocked) throw new NotFoundException('Account not found');
    const directKey = [userId, other.id].sort().join(':');
    const existing = await this.prisma.conversation.findUnique({
      where: { directKey },
      select: { id: true, type: true, createdAt: true },
    });
    if (existing) return { ...existing, alreadyExists: true };

    try {
      const conversation = await this.prisma.conversation.create({
        data: {
          type: ConversationType.DIRECT,
          directKey,
          members: {
            create: [
              { userId, role: ConversationMemberRole.OWNER },
              { userId: other.id, role: ConversationMemberRole.MEMBER },
            ],
          },
        },
        select: { id: true, type: true, createdAt: true },
      });
      return { ...conversation, alreadyExists: false };
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      const raced = await this.prisma.conversation.findUnique({
        where: { directKey },
        select: { id: true, type: true, createdAt: true },
      });
      if (raced) return { ...raced, alreadyExists: true };
      throw error;
    }
  }

  async createGroup(userId: string, dto: CreateGroupDto) {
    const usernames = [...new Set(dto.memberUsernames.map((name) => name.toLowerCase()))];
    const users = await this.prisma.user.findMany({
      where: { username: { in: usernames }, status: UserStatus.ACTIVE },
      select: { id: true, username: true },
    });
    if (users.length !== usernames.length) throw new BadRequestException('One or more group members are unavailable');
    if (users.some((user) => user.id === userId)) throw new BadRequestException('Do not include yourself in the member list');
    return this.prisma.conversation.create({
      data: {
        type: ConversationType.GROUP,
        title: dto.title.trim(),
        members: {
          create: [
            { userId, role: ConversationMemberRole.OWNER },
            ...users.map((user) => ({ userId: user.id, role: ConversationMemberRole.MEMBER })),
          ],
        },
      },
      select: { id: true, type: true, title: true, createdAt: true },
    });
  }

  async listConversations(userId: string, query: MessagesQueryDto) {
    const rows = await this.prisma.conversation.findMany({
      where: { members: { some: { userId } } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        type: true,
        title: true,
        updatedAt: true,
        members: {
          select: {
            user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
          },
        },
        messages: {
          where: { deletedAt: null },
          take: 1,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, content: true, createdAt: true, senderId: true },
        },
      },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async listMessages(userId: string, conversationId: string, query: MessagesQueryDto) {
    const membership = await this.assertMember(userId, conversationId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId, deletedAt: null },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        content: true,
        createdAt: true,
        editedAt: true,
        senderId: true,
        sender: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });
    const more = rows.length > query.limit;
    const items = more ? rows.slice(0, query.limit) : rows;
    const recipients = membership.conversation.members.filter((entry) => entry.userId !== userId);
    const messageIds = items.map((message) => message.id);
    const [reactionGroups, myReactions] = messageIds.length
      ? await Promise.all([
          this.prisma.messageReaction.groupBy({
            by: ['messageId', 'emoji'],
            where: { messageId: { in: messageIds } },
            _count: { _all: true },
          }),
          this.prisma.messageReaction.findMany({
            where: { messageId: { in: messageIds }, userId },
            select: { messageId: true, emoji: true },
          }),
        ])
      : [[], []];
    const messagesWithReadState = items.map((message) => ({
      ...message,
      readByCount: recipients.filter((recipient) =>
        recipient.lastReadAt !== null && recipient.lastReadAt >= message.createdAt,
      ).length,
      recipientCount: recipients.length,
      reactions: reactionGroups
        .filter((reaction) => reaction.messageId === message.id)
        .map((reaction) => ({
          emoji: reaction.emoji,
          count: reaction._count._all,
          reactedByMe: myReactions.some((mine) => mine.messageId === message.id && mine.emoji === reaction.emoji),
        })),
    }));
    return { items: messagesWithReadState, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }


  async toggleMessageReaction(userId: string, conversationId: string, messageId: string, emoji: string) {
    await this.assertMember(userId, conversationId);
    if (!MESSAGE_REACTION_EMOJIS.includes(emoji as typeof MESSAGE_REACTION_EMOJIS[number])) {
      throw new BadRequestException('Unsupported reaction');
    }
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId, deletedAt: null },
      select: { id: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    const where = { messageId_userId_emoji: { messageId, userId, emoji } };
    const existing = await this.prisma.messageReaction.findUnique({ where, select: { id: true } });
    if (existing) {
      await this.prisma.messageReaction.delete({ where: { id: existing.id } });
      return { active: false, emoji };
    }
    await this.prisma.messageReaction.create({ data: { messageId, userId, emoji } });
    return { active: true, emoji };
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    await this.assertMember(userId, conversationId);
    const content = dto.content.trim();
    if (!content) throw new BadRequestException('Message cannot be empty');
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: { conversationId, senderId: userId, content },
        select: {
          id: true,
          conversationId: true,
          senderId: true,
          content: true,
          createdAt: true,
          sender: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        },
      });
      await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
      return message;
    });
  }

  async editMessage(userId: string, conversationId: string, messageId: string, dto: SendMessageDto) {
    await this.assertMember(userId, conversationId);
    const content = dto.content.trim();
    if (!content) throw new BadRequestException('Message cannot be empty');
    const result = await this.prisma.message.updateMany({
      where: { id: messageId, conversationId, senderId: userId, deletedAt: null },
      data: { content, editedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Message not found');
    return this.prisma.message.findFirst({
      where: { id: messageId, conversationId, senderId: userId, deletedAt: null },
      select: { id: true, conversationId: true, senderId: true, content: true, createdAt: true, editedAt: true },
    });
  }

  async deleteMessage(userId: string, conversationId: string, messageId: string) {
    await this.assertMember(userId, conversationId);
    const result = await this.prisma.message.updateMany({
      where: { id: messageId, conversationId, senderId: userId, deletedAt: null },
      data: { content: '', deletedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Message not found');
    return { success: true };
  }

  async markRead(userId: string, conversationId: string) {
    await this.assertMember(userId, conversationId);
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
    });
    return { success: true };
  }
}
