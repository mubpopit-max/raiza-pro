import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { MembershipsService } from './memberships.service';

type AuthenticatedRequest = { user: { sub: string } };

@Controller('memberships')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get('plans')
  plans() {
    return this.memberships.plans();
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  current(@Req() req: AuthenticatedRequest) {
    return this.memberships.current(req.user.sub);
  }
}
