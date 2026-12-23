import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { FeedQueryDto } from '../posts/dto/feed-query.dto';
import { SocialService } from './social.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Post('users/:userId/block')
  blockUser(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.blockUser(req.user.sub, userId);
  }

  @Delete('users/:userId/block')
  unblockUser(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.unblockUser(req.user.sub, userId);
  }

  @Get('me/blocks')
  listBlockedUsers(@Req() req: AuthenticatedRequest, @Query() query: FeedQueryDto) {
    return this.social.listBlockedUsers(req.user.sub, query);
  }

  @Get('users/:userId')
  getProfile(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.getProfile(req.user.sub, userId);
  }

  @Get('users/:userId/posts')
  getProfilePosts(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string, @Query() query: FeedQueryDto) {
    return this.social.listProfilePosts(req.user.sub, userId, query);
  }

  @Post('users/:userId/follow')
  follow(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.follow(req.user.sub, userId);
  }

  @Delete('users/:userId/follow')
  unfollow(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.unfollow(req.user.sub, userId);
  }

  @Get('users/:userId/follow-status')
  getFollowStatus(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.social.getFollowStatus(req.user.sub, userId);
  }

  @Get('users/:userId/followers')
  getFollowers(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string, @Query() query: FeedQueryDto) {
    return this.social.listConnections(req.user.sub, userId, 'followers', query);
  }

  @Get('users/:userId/following')
  getFollowing(@Req() req: AuthenticatedRequest, @Param('userId', ParseUUIDPipe) userId: string, @Query() query: FeedQueryDto) {
    return this.social.listConnections(req.user.sub, userId, 'following', query);
  }

  @Get('me/follow-requests')
  getFollowRequests(@Req() req: AuthenticatedRequest, @Query() query: FeedQueryDto) {
    return this.social.listFollowRequests(req.user.sub, query);
  }

  @Post('me/follow-requests/:followerId/accept')
  acceptFollowRequest(@Req() req: AuthenticatedRequest, @Param('followerId', ParseUUIDPipe) followerId: string) {
    return this.social.respondToFollowRequest(req.user.sub, followerId, true);
  }

  @Delete('me/follow-requests/:followerId')
  rejectFollowRequest(@Req() req: AuthenticatedRequest, @Param('followerId', ParseUUIDPipe) followerId: string) {
    return this.social.respondToFollowRequest(req.user.sub, followerId, false);
  }
}
