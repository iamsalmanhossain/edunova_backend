import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsValidSemesterWeights } from './semester-weights.validator.js';

/**
 * DTO for creating a new BTEB Probidhan (regulation) with semester weights summing to 100.
 */
export class CreateProbidhanDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsValidSemesterWeights()
  semesterWeights!: Record<string, number>;
}
