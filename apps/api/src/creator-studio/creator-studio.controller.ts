import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreatorStudioService } from './creator-studio.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('creator/studio')
export class CreatorStudioController {
  constructor(private readonly studio: CreatorStudioService) {}

  @Get('overview')
  overview(@Req() req: AuthenticatedRequest) {
    return this.studio.overview(req.user.sub);
  }
}
