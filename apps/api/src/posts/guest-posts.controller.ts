import { Controller, Get, Query } from '@nestjs/common';
import { FeedQueryDto } from './dto/feed-query.dto';
import { PostsService } from './posts.service';

@Controller('guest/posts')
export class GuestPostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('feed')
  feed(@Query() query: FeedQueryDto) {
    return this.posts.guestFeed(query);
  }
}
