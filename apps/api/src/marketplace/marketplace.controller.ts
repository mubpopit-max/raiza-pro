import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateMarketplaceItemDto } from './dto/create-item.dto';
import { MarketplaceQueryDto } from './dto/marketplace-query.dto';
import { PurchaseMarketplaceItemDto } from './dto/purchase-item.dto';
import { MarketplaceService } from './marketplace.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('marketplace')
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Post('items')
  createItem(@Req() req: AuthenticatedRequest, @Body() dto: CreateMarketplaceItemDto) {
    return this.marketplace.createItem(req.user.sub, dto);
  }

  @Get('items')
  listItems(@Query() query: MarketplaceQueryDto) {
    return this.marketplace.listItems(query);
  }

  @Delete('items/:itemId')
  archiveItem(@Req() req: AuthenticatedRequest, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.marketplace.archiveItem(req.user.sub, itemId);
  }

  @Post('items/:itemId/purchase')
  purchase(@Req() req: AuthenticatedRequest, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: PurchaseMarketplaceItemDto) {
    return this.marketplace.purchase(req.user.sub, itemId, dto);
  }

  @Get('orders')
  orders(@Req() req: AuthenticatedRequest) {
    return this.marketplace.orders(req.user.sub);
  }

  @Get('orders/:orderId/download')
  download(@Req() req: AuthenticatedRequest, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.marketplace.download(req.user.sub, orderId);
  }
}
