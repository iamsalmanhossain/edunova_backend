import { Type, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ExamType, Shift } from '@prisma/client';

export class ImportExcelResultDto {
  @IsUUID('4')
  subjectId!: string;

  @IsString()
  @MinLength(2, { message: 'Exam name must be at least 2 characters' })
  @MaxLength(120, { message: 'Exam name cannot exceed 120 characters' })
  examName!: string;

  @IsOptional()
  @IsEnum(ExamType)
  examType?: ExamType = ExamType.MID_TERM;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  semester!: number;

  @IsString()
  @MinLength(4)
  @MaxLength(30)
  session!: string;

  @IsOptional()
  @IsEnum(Shift)
  shift?: Shift;

  @Type(() => Number)
  @IsNumber()
  @Min(1, { message: 'totalMarks must be at least 1' })
  totalMarks!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  passMarks?: number;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  publish?: boolean = false;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}

