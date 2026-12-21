import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { DiscoveryQueryDto } from './dto/discovery-query.dto';
import { DiscoveryService } from './discovery.service';

@UseGuards(AccessTokenGuard)
@Controller('discover')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get('search')
  search(@Query() query: DiscoveryQueryDto) {
    return this.discovery.search(query);
  }
}
