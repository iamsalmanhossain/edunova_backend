import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ShiftDto } from '../../../../auth/dto/student-register.dto.js';

export class QueryTeacherStudentsDto {
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @Type(() => Number)
  @IsOptional()
  semester?: number;

  @IsString()
  @IsOptional()
  semesterId?: string;

  @IsUUID('4', { message: 'subjectId must be a valid UUID' })
  @IsOptional()
  subjectId?: string;

  @IsEnum(ShiftDto, { message: 'shift must be FIRST_SHIFT or SECOND_SHIFT' })
  @IsOptional()
  shift?: ShiftDto;

  @IsString()
  @IsOptional()
  shiftId?: string;

  @IsString()
  @IsOptional()
  search?: string;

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
