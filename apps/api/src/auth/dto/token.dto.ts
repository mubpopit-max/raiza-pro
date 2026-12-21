import { IsJWT, IsString } from 'class-validator';

export class TokenDto {
  @IsString()
  @IsJWT()
  refreshToken!: string;
}
