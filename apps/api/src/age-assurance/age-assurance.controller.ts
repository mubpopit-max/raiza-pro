import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AgeAssuranceService } from './age-assurance.service';
import { UpdateAgeAssessmentDto } from './dto/update-age-assessment.dto';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('me/age-assessment')
export class AgeAssuranceController {
  constructor(private readonly ageAssurance: AgeAssuranceService) {}

  @Get()
  get(@Req() req: AuthenticatedRequest) {
    return this.ageAssurance.getAssessment(req.user.sub);
  }

  @Patch()
  update(@Req() req: AuthenticatedRequest, @Body() dto: UpdateAgeAssessmentDto) {
    return this.ageAssurance.updateSelfDeclaration(req.user.sub, dto);
  }
}
