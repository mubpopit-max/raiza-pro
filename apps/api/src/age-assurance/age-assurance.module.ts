import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AgeAssuranceController } from './age-assurance.controller';
import { AgeAssuranceService } from './age-assurance.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AgeAssuranceController],
  providers: [AgeAssuranceService],
})
export class AgeAssuranceModule {}
