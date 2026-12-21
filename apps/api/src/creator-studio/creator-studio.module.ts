import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CreatorStudioController } from './creator-studio.controller';
import { CreatorStudioService } from './creator-studio.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [CreatorStudioController],
  providers: [CreatorStudioService],
})
export class CreatorStudioModule {}
