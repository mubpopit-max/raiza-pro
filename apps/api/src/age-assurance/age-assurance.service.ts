import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AgeAssuranceStatus, AgeBand } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { UpdateAgeAssessmentDto } from './dto/update-age-assessment.dto';

@Injectable()
export class AgeAssuranceService {
  constructor(private readonly prisma: PrismaService) {}

  async getAssessment(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ageBand: true, ageAssuranceStatus: true, ageAssuranceUpdatedAt: true },
    });
    if (!user) throw new NotFoundException('Account not found');
    return {
      ...user,
      adultContentAccess: user.ageBand === AgeBand.AGE_18_PLUS && user.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED,
      note: 'Self-declaration does not count as verified age assurance. Adult-rated content remains locked until an approved verification provider confirms eligibility.',
    };
  }

  async updateSelfDeclaration(userId: string, dto: UpdateAgeAssessmentDto) {
    if (!dto.confirmSelfDeclaration) throw new BadRequestException('Age declaration confirmation is required');
    const existing = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageAssuranceStatus: true } });
    if (!existing) throw new NotFoundException('Account not found');
    if (existing.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED) return this.getAssessment(userId);
    if (existing.ageAssuranceStatus === AgeAssuranceStatus.REJECTED) throw new BadRequestException('Age verification was rejected; independent re-verification is required');
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ageBand: dto.ageBand === 'AGE_18_PLUS' ? AgeBand.AGE_18_PLUS : AgeBand.AGE_13_TO_17,
        ageAssuranceStatus: AgeAssuranceStatus.SELF_DECLARED,
        ageAssuranceUpdatedAt: new Date(),
      },
      select: { ageBand: true, ageAssuranceStatus: true, ageAssuranceUpdatedAt: true },
    });
    return {
      ...user,
      adultContentAccess: false,
      note: 'Your age band is self-declared only. Adult-rated content requires independent verification.',
    };
  }
}
