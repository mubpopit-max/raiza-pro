import { IsEnum, IsInt, IsString, Max, Min } from 'class-validator';
import { MediaKind } from '@prisma/client';

export class CreateUploadDto {
  @IsEnum(MediaKind)
  kind!: MediaKind;

  @IsString()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(262144000)
  sizeBytes!: number;
}
