import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamType, ResultPublicationStatus, Shift } from '@prisma/client';

export class QueryTeacherResultsDto {
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @IsOptional()
  @Type(() => Number)
  semester?: number;

  @IsUUID('4')
  @IsOptional()
  subjectId?: string;

  @IsString()
  @IsOptional()
  session?: string;

  @IsEnum(Shift)
  @IsOptional()
  shift?: Shift;

  @IsEnum(ResultPublicationStatus)
  @IsOptional()
  status?: ResultPublicationStatus;

  @IsEnum(ExamType)
  @IsOptional()
  examType?: ExamType;

  @IsString()
  @IsOptional()
  search?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}

