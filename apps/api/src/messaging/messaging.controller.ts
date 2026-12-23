import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateDirectDto } from './dto/create-direct.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { MessagesQueryDto } from './dto/messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { MessageReactionDto } from './dto/message-reaction.dto';
import { MessagingService } from './messaging.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('messaging')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Post('direct')
  createDirect(@Req() req: AuthenticatedRequest, @Body() dto: CreateDirectDto) {
    return this.messaging.createDirect(req.user.sub, dto);
  }

  @Post('groups')
  createGroup(@Req() req: AuthenticatedRequest, @Body() dto: CreateGroupDto) {
    return this.messaging.createGroup(req.user.sub, dto);
  }

  @Get('conversations')
  listConversations(@Req() req: AuthenticatedRequest, @Query() query: MessagesQueryDto) {
    return this.messaging.listConversations(req.user.sub, query);
  }

  @Get('conversations/:conversationId/messages')
  listMessages(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) id: string, @Query() query: MessagesQueryDto) {
    return this.messaging.listMessages(req.user.sub, id, query);
  }

  @Post('conversations/:conversationId/messages')
  sendMessage(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.messaging.sendMessage(req.user.sub, id, dto);
  }

  @Post('conversations/:conversationId/messages/:messageId/reactions')
  toggleReaction(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: MessageReactionDto) {
    return this.messaging.toggleMessageReaction(req.user.sub, conversationId, messageId, dto.emoji);
  }

  @Patch('conversations/:conversationId/messages/:messageId')
  editMessage(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: SendMessageDto) {
    return this.messaging.editMessage(req.user.sub, conversationId, messageId, dto);
  }

  @Delete('conversations/:conversationId/messages/:messageId')
  deleteMessage(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string) {
    return this.messaging.deleteMessage(req.user.sub, conversationId, messageId);
  }

  @Post('conversations/:conversationId/read')
  markRead(@Req() req: AuthenticatedRequest, @Param('conversationId', ParseUUIDPipe) id: string) {
    return this.messaging.markRead(req.user.sub, id);
  }
}
