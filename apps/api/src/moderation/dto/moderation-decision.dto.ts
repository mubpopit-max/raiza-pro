import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ModerationAction } from '@prisma/client';

export class ModerationDecisionDto {
  @IsEnum(ModerationAction)
  action!: ModerationAction;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
