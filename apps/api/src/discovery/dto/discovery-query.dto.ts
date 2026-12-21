import { IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class DiscoveryQueryDto {
  @IsString()
  @Length(2, 80)
  q!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit = 10;

  @IsOptional()
  @IsUUID()
  cursor?: string;
}
