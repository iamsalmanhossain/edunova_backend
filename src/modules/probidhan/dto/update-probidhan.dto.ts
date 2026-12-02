import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsValidSemesterWeights } from './semester-weights.validator.js';

export class UpdateProbidhanDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsValidSemesterWeights()
  semesterWeights?: Record<string, number>;
}
