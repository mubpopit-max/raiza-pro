import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AdminAnalyticsService } from './admin-analytics.service';

type AuthenticatedRequest = { user: { sub: string; role: string } };

@UseGuards(AccessTokenGuard)
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AdminAnalyticsService) {}

  @Get('overview')
  overview(@Req() req: AuthenticatedRequest) {
    return this.analytics.overview(req.user.sub, req.user.role);
  }
}
