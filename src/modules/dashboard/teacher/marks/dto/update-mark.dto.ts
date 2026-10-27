import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateMarkDto {
  @IsNumber()
  @Min(0, { message: 'obtainedMarks cannot be negative' })
  @Type(() => Number)
  obtainedMarks!: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}
