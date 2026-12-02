import { Type } from 'class-transformer';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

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
