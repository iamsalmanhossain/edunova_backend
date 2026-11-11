import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExamType } from '@prisma/client';

export class CreateExamDto {
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @Type(() => Number)
  semester!: number;

  @IsUUID('4', { message: 'subjectId must be a valid UUID' })
  @IsNotEmpty()
  subjectId!: string;

  @IsString()
  @IsOptional()
  session?: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEnum(ExamType)
  @IsOptional()
  examType?: ExamType = ExamType.MID_TERM;

  @IsNumber()
  @IsPositive({ message: 'totalMarks must be greater than zero' })
  @Type(() => Number)
  totalMarks!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  passMarks?: number;

  @IsString()
  @IsOptional()
  examDate?: string;

  @IsString()
  @IsOptional()
  remarks?: string;

  @IsOptional()
  @IsString()
  shift?: string;
}
