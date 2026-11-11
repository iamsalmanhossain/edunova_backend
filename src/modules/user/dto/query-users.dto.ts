import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { ShiftDto } from '../../auth/dto/student-register.dto.js';

export class QueryUsersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @IsOptional()
  @IsUUID('4')
  instituteId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  semester?: number;

  @IsOptional()
  @IsEnum(ShiftDto)
  shift?: ShiftDto;

  @IsOptional()
  @IsString()
  rollNo?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;
}
