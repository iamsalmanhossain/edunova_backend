import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { AccountStatusDto } from './user-status.dto.js';
import { ShiftDto } from '../../../../auth/dto/student-register.dto.js';

export enum TeacherApprovalFilterDto {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class QueryAdminTeachersDto {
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
  @IsEnum(TeacherApprovalFilterDto)
  approvalStatus?: TeacherApprovalFilterDto;

  @IsOptional()
  @IsUUID('4')
  departmentId?: string;

  @IsOptional()
  @IsEnum(ShiftDto)
  shift?: ShiftDto;

  @IsOptional()
  @IsUUID('4')
  instituteId?: string;
}
