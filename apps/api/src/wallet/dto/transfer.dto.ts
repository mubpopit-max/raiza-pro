import { IsString, Length, Matches } from 'class-validator';

export class TransferDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,30}$/)
  recipientUsername!: string;

  @IsString()
  @Matches(/^[1-9][0-9]{0,17}$/)
  amount!: string;

  @IsString()
  @Length(16, 80)
  @Matches(/^[a-zA-Z0-9_-]+$/)
  idempotencyKey!: string;
}
