import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [MediaController],
  providers: [MediaService, StorageService],
  exports: [StorageService],
})
export class MediaModule {}
