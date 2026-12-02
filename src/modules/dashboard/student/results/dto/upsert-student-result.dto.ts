import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class UpsertStudentResultDto {
  @IsUUID()
  departmentId!: string;

  @IsOptional()
  @IsUUID()
  probidhanId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  semester!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  gpa!: number;

  @IsOptional()
  @IsBoolean()
  isReferred?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  simulated8thGpa?: number;
}
