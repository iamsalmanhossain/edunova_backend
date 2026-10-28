import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamType } from '@prisma/client';

export class QueryStudentResultsDto {
  @IsInt()
  @Min(1)
  @Max(8)
  @IsOptional()
  @Type(() => Number)
  semester?: number;

  @IsString()
  @IsOptional()
  session?: string;

  @IsUUID('4')
  @IsOptional()
  subjectId?: string;

  @IsEnum(ExamType)
  @IsOptional()
  examType?: ExamType;
}
