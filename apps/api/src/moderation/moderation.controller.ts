import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateReportDto } from './dto/create-report.dto';
import { ModerationDecisionDto } from './dto/moderation-decision.dto';
import { ModerationQueueQueryDto } from './dto/moderation-queue-query.dto';
import { AutomatedFlagDecisionDto } from './dto/automated-flag-decision.dto';
import { ModerationService } from './moderation.service';

type AuthenticatedRequest = { user: { sub: string; role: string } };

@UseGuards(AccessTokenGuard)
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Post('reports')
  createReport(@Req() req: AuthenticatedRequest, @Body() dto: CreateReportDto) {
    return this.moderation.createReport(req.user.sub, dto);
  }

  @Get('moderation/reports')
  listQueue(@Req() req: AuthenticatedRequest, @Query() query: ModerationQueueQueryDto) {
    return this.moderation.listQueue(req.user.role, query);
  }

  @Post('moderation/reports/:reportId/claim')
  claim(@Req() req: AuthenticatedRequest, @Param('reportId', ParseUUIDPipe) reportId: string) {
    return this.moderation.claim(req.user.role, req.user.sub, reportId);
  }

  @Post('moderation/reports/:reportId/decision')
  decide(
    @Req() req: AuthenticatedRequest,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() dto: ModerationDecisionDto,
  ) {
    return this.moderation.decide(req.user.role, req.user.sub, reportId, dto);
  }
}
