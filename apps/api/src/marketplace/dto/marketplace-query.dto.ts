import { IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class MarketplaceQueryDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit = 20;

  @IsOptional()
  @IsUUID()
  cursor?: string;
}
