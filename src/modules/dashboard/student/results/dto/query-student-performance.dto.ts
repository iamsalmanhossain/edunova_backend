import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

/**
 * Query parameters for fetching student CGPA performance and 8th-semester simulations.
 */
export class QueryStudentPerformanceDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  simulated8thGpa?: number;

  @IsOptional()
  @IsUUID()
  probidhanId?: string;
}
