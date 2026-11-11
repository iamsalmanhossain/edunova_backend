import { Type } from 'class-transformer';
import {
  IsArray,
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
  ValidateNested,
} from 'class-validator';
import { ExamType, Shift } from '@prisma/client';

export class StudentMarkEntryDto {
  @IsOptional()
  @IsUUID('4', { message: 'studentId must be a valid UUID' })
  studentId?: string;

  @IsOptional()
  @IsString()
  rollNo?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'obtainedMarks cannot be negative' })
  obtainedMarks!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}

export class SubmitResultDto {
  @IsUUID('4')
  subjectId!: string;

  @IsString()
  @MinLength(2, { message: 'Exam name must be at least 2 characters' })
  @MaxLength(120, { message: 'Exam name cannot exceed 120 characters' })
  examName!: string; // e.g. "Class Test 1", "Midterm Examination", "Final", "Quiz 1"

  @IsOptional()
  @IsEnum(ExamType)
  examType?: ExamType = ExamType.MID_TERM;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  semester!: number;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  session?: string; // Optional (e.g. "2024-25" or auto-detected)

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
  @IsBoolean()
  publish?: boolean = false; // When true, result is immediately published for students

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudentMarkEntryDto)
  marks!: StudentMarkEntryDto[];
}

