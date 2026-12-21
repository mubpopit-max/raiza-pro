import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateCommunityDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsString()
  @Length(3, 90)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(['PUBLIC', 'PRIVATE'])
  visibility?: 'PUBLIC' | 'PRIVATE';
}
