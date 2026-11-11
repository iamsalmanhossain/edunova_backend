import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AttendanceTypeDto } from './create-attendance-session.dto.js';

export class QueryAttendanceHistoryDto {
  @IsUUID('4')
  @IsOptional()
  subjectId?: string;

  @IsEnum(AttendanceTypeDto)
  @IsOptional()
  type?: AttendanceTypeDto;

  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @Type(() => Number)
  @IsOptional()
  semester?: number;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  page?: number = 1;

  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  limit?: number = 20;
}
