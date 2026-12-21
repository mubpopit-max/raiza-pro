import { Injectable, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer, WsException } from '@nestjs/websockets';
import { UserStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.module';
import { MessagingService } from './messaging.service';

type AccessPayload = { sub: string; sid: string; typ: string };

@WebSocketGateway({ namespace: '/messaging' })
@Injectable()
export class MessagingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
  ) {}

  async handleConnection(client: Socket) {
    const authToken = client.handshake.auth?.accessToken;
    const header = client.handshake.headers.authorization;
    const token = typeof authToken === 'string'
      ? authToken
      : typeof header === 'string' && header.startsWith('Bearer ')
        ? header.slice(7)
        : '';
    try {
      if (!token) throw new Error('Missing access token');
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      if (payload.typ !== 'access' || !payload.sub || !payload.sid) throw new Error('Invalid access token');
      const session = await this.prisma.refreshSession.findUnique({
        where: { id: payload.sid },
        select: { userId: true, revokedAt: true, expiresAt: true, user: { select: { status: true } } },
      });
      if (!session || session.userId !== payload.sub || session.revokedAt ||
          session.expiresAt <= new Date() || session.user.status !== UserStatus.ACTIVE) {
        throw new Error('Session is not active');
      }
      client.data.userId = payload.sub;
      client.emit('messaging:ready', { userId: payload.sub });
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {}

  @SubscribeMessage('conversation:join')
  async joinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const userId = client.data.userId as string | undefined;
    if (!userId || !payload?.conversationId) throw new WsException('Invalid conversation join request');
    try {
      await this.messaging.assertMember(userId, payload.conversationId);
      await client.join(this.room(payload.conversationId));
      return { success: true, conversationId: payload.conversationId };
    } catch {
      throw new WsException('Conversation not found');
    }
  }

  @SubscribeMessage('conversation:leave')
  async leaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    if (!payload?.conversationId) throw new WsException('Invalid conversation leave request');
    await client.leave(this.room(payload.conversationId));
    return { success: true };
  }

  @SubscribeMessage('message:send')
  async sendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string; content?: string },
  ) {
    const userId = client.data.userId as string | undefined;
    if (!userId || !payload?.conversationId || typeof payload.content !== 'string' ||
        !payload.content.trim() || payload.content.length > 4000) {
      throw new WsException('Invalid message payload');
    }
    try {
      const message = await this.messaging.sendMessage(userId, payload.conversationId, { content: payload.content });
      this.server.to(this.room(payload.conversationId)).emit('message:new', message);
      return { success: true, message };
    } catch {
      throw new WsException('Message could not be sent');
    }
  }

  @SubscribeMessage('call:signal')
  async relayCallSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string; kind?: string; signal?: unknown },
  ) {
    const userId = client.data.userId as string | undefined;
    const allowed = ['offer', 'answer', 'ice', 'end'];
    if (!userId || !payload?.conversationId || !payload.kind || !allowed.includes(payload.kind)) {
      throw new WsException('Invalid call signaling payload');
    }
    let encoded = '';
    try { encoded = JSON.stringify(payload.signal ?? null); } catch { throw new WsException('Invalid signaling data'); }
    if (encoded.length > 65_536) throw new WsException('Signaling payload is too large');
    try {
      await this.messaging.assertMember(userId, payload.conversationId);
      client.to(this.room(payload.conversationId)).emit('call:signal', {
        fromUserId: userId,
        kind: payload.kind,
        signal: payload.signal ?? null,
      });
      return { success: true };
    } catch {
      throw new WsException('Conversation not found');
    }
  }

  private room(conversationId: string) {
    return 'conversation:' + conversationId;
  }
}
