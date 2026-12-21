import { IsString, Matches } from 'class-validator';

export class CreateDirectDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,30}$/)
  username!: string;
}
