import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class SemesterGpaItemDto {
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
}

export class CalculateCgpaDto {
  @IsUUID()
  probidhanId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SemesterGpaItemDto)
  semesters!: SemesterGpaItemDto[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(4)
  simulated8thGpa?: number;
}
