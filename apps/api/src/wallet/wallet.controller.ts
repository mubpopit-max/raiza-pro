import { Controller, Get, Post, Body, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { TransferDto } from './dto/transfer.dto';
import { WalletQueryDto } from './dto/wallet-query.dto';
import { WalletService } from './wallet.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  balances(@Req() req: AuthenticatedRequest) {
    return this.wallet.balances(req.user.sub);
  }

  @Get('transactions')
  history(@Req() req: AuthenticatedRequest, @Query() query: WalletQueryDto) {
    return this.wallet.history(req.user.sub, query);
  }

  @Post('transfers')
  transfer(@Req() req: AuthenticatedRequest, @Body() dto: TransferDto) {
    return this.wallet.transferRzc(req.user.sub, dto);
  }
}
