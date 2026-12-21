import { IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';

export class CreateMarketplaceItemDto {
  @IsString()
  @Length(2, 120)
  title!: string;

  @IsString()
  @MaxLength(2000)
  description!: string;

  @IsString()
  @Matches(/^[1-9][0-9]{0,17}$/)
  priceRzc!: string;

  @IsUUID()
  mediaAssetId!: string;
}
