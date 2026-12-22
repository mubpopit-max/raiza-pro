import { Controller, Delete, Get, Param, ParseUUIDPipe, Post, Body, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CommunitiesService } from './communities.service';
import { CreateCommunityDto } from './dto/create-community.dto';
import { CommunityQueryDto } from './dto/community-query.dto';
import { CreateCommunityPostDto } from './dto/create-community-post.dto';
import { CreateCommunityCommentDto } from './dto/create-community-comment.dto';
import { SetMemberRoleDto } from './dto/set-member-role.dto';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('communities')
export class CommunitiesController {
  constructor(private readonly communities: CommunitiesService) {}

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCommunityDto) {
    return this.communities.create(req.user.sub, dto);
  }

  @Get()
  list(@Req() req: AuthenticatedRequest, @Query() query: CommunityQueryDto) {
    return this.communities.list(req.user.sub, query);
  }

  @Get(':communityId')
  detail(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string) {
    return this.communities.detail(req.user.sub, id);
  }

  @Post(':communityId/join')
  join(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string) {
    return this.communities.join(req.user.sub, id);
  }

  @Delete(':communityId/leave')
  leave(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string) {
    return this.communities.leave(req.user.sub, id);
  }

  @Post(':communityId/posts')
  createPost(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Body() dto: CreateCommunityPostDto) {
    return this.communities.createPost(req.user.sub, id, dto.content);
  }

  @Delete(':communityId/posts/:postId')
  deletePost(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.communities.deletePost(req.user.sub, id, postId);
  }

  @Post(':communityId/posts/:postId/comments')
  createComment(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string,
    @Param('postId', ParseUUIDPipe) postId: string, @Body() dto: CreateCommunityCommentDto) {
    return this.communities.createComment(req.user.sub, id, postId, dto.content, dto.parentId);
  }

  @Get(':communityId/posts/:postId/comments')
  listComments(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string,
    @Param('postId', ParseUUIDPipe) postId: string, @Query() query: CommunityQueryDto) {
    return this.communities.listComments(req.user.sub, id, postId, query);
  }

  @Delete(':communityId/comments/:commentId')
  deleteComment(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string,
    @Param('commentId', ParseUUIDPipe) commentId: string) {
    return this.communities.deleteComment(req.user.sub, id, commentId);
  }

  @Get(':communityId/posts')
  listPosts(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Query() query: CommunityQueryDto) {
    return this.communities.listPosts(req.user.sub, id, query);
  }

  @Get(':communityId/members')
  members(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Query() query: CommunityQueryDto) {
    return this.communities.listMembers(req.user.sub, id, query);
  }

  @Get(':communityId/requests')
  joinRequests(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Query() query: CommunityQueryDto) {
    return this.communities.listJoinRequests(req.user.sub, id, query);
  }

  @Post(':communityId/members/:memberId/approve')
  approve(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.communities.approve(req.user.sub, id, memberId);
  }

  @Post(':communityId/members/:memberId/role')
  setRole(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string, @Body() dto: SetMemberRoleDto) {
    return this.communities.setRole(req.user.sub, id, memberId, dto.role);
  }

  @Delete(':communityId/members/:memberId')
  removeMember(@Req() req: AuthenticatedRequest, @Param('communityId', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.communities.removeMember(req.user.sub, id, memberId);
  }
}
