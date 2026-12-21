import { IsString, Length, Matches } from 'class-validator';

export class PurchaseMarketplaceItemDto {
  @IsString()
  @Length(16, 80)
  @Matches(/^[a-zA-Z0-9_-]+$/)
  idempotencyKey!: string;
}
