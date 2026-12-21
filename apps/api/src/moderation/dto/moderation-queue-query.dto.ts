import { IsEnum, IsOptional } from 'class-validator';
import { ReportStatus } from '@prisma/client';
import { FeedQueryDto } from '../../posts/dto/feed-query.dto';

export class ModerationQueueQueryDto extends FeedQueryDto {
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;
}
