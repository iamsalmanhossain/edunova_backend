import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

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
