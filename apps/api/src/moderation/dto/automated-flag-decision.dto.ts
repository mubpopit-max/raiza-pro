import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class AutomatedFlagDecisionDto {
  @IsIn(['CLEAR', 'HIDE'])
  action!: 'CLEAR' | 'HIDE';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
