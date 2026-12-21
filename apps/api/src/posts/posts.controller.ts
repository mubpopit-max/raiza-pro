import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { PostsService } from './posts.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller()
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Post('posts')
  createPost(@Req() req: AuthenticatedRequest, @Body() dto: CreatePostDto) {
    return this.posts.createPost(req.user.sub, dto);
  }

  @Get('posts/feed')
  feed(@Req() req: AuthenticatedRequest, @Query() query: FeedQueryDto) {
    return this.posts.feed(req.user.sub, query);
  }

  @Get('posts/:postId')
  getPost(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.posts.getPost(req.user.sub, postId);
  }

  @Post('posts/:postId/view')
  recordView(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.posts.recordView(req.user.sub, postId);
  }

  @Delete('posts/:postId')
  deletePost(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.posts.deletePost(req.user.sub, postId);
  }

  @Post('posts/:postId/comments')
  createComment(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string, @Body() dto: CreateCommentDto) {
    return this.posts.createComment(req.user.sub, postId, dto);
  }

  @Get('posts/:postId/comments')
  listComments(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string, @Query() query: FeedQueryDto) {
    return this.posts.listComments(req.user.sub, postId, query);
  }

  @Delete('comments/:commentId')
  deleteComment(@Req() req: AuthenticatedRequest, @Param('commentId', ParseUUIDPipe) commentId: string) {
    return this.posts.deleteComment(req.user.sub, commentId);
  }

  @Post('posts/:postId/like')
  toggleLike(@Req() req: AuthenticatedRequest, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.posts.toggleLike(req.user.sub, postId);
  }
}
