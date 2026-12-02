import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

/**
 * DTO for selecting or switching a student's active Probidhan regulation.
 */
export class SelectStudentProbidhanDto {
  @IsUUID()
  probidhanId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  simulated8thGpa?: number;
}
