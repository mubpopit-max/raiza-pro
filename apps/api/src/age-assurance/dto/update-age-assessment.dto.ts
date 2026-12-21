import { IsIn, IsBoolean } from 'class-validator';

export class UpdateAgeAssessmentDto {
  @IsIn(['AGE_13_TO_17', 'AGE_18_PLUS'])
  ageBand!: 'AGE_13_TO_17' | 'AGE_18_PLUS';

  @IsBoolean()
  confirmSelfDeclaration!: boolean;
}
