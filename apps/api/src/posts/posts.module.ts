import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PostsController } from './posts.controller';
import { GuestPostsController } from './guest-posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [PostsController, GuestPostsController],
  providers: [PostsService],
})
export class PostsModule {}
