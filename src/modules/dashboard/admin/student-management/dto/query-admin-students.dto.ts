import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { AccountStatusDto } from '../../teacher-management/dto/user-status.dto.js';
import { ShiftDto } from '../../../../auth/dto/student-register.dto.js';

export class QueryAdminStudentsDto {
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
  @IsEnum(AccountStatusDto)
  status?: AccountStatusDto;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  semester?: number;

  @IsOptional()
  @IsEnum(ShiftDto)
  shift?: ShiftDto;

  @IsOptional()
  @IsString()
  session?: string;

  @IsOptional()
  @IsString()
  rollNo?: string;

  @IsOptional()
  @IsUUID('4')
  instituteId?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;
}
