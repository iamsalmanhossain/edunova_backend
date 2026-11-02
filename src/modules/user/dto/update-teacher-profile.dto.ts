import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { GenderDto } from './update-student-profile.dto.js';
import { ShiftDto } from '../../auth/dto/student-register.dto.js';

export class UpdateTeacherProfileDto {
  @IsUUID('4')
  @IsOptional()
  instituteId?: string;

  @IsUUID('4')
  @IsOptional()
  departmentId?: string;

  @IsEnum(ShiftDto)
  @IsOptional()
  shift?: ShiftDto;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  designation?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  qualification?: string;

  @IsEnum(GenderDto)
  @IsOptional()
  gender?: GenderDto;

  @IsString()
  @IsOptional()
  @MaxLength(10)
  bloodGroup?: string;

  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @IsDateString()
  @IsOptional()
  dateOfJoining?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  bio?: string;
}
