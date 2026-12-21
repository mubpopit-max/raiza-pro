import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Length, Matches } from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @Length(2, 100)
  title!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(49)
  @IsString({ each: true })
  @Matches(/^[a-zA-Z0-9_]{3,30}$/, { each: true })
  memberUsernames!: string[];
}
