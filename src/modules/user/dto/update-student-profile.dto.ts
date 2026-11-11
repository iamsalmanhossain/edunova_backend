import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ShiftDto } from '../../auth/dto/student-register.dto.js';

export enum GenderDto {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export class UpdateStudentProfileDto {
  @IsUUID('4')
  @IsOptional()
  instituteId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  rollNo?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  registrationNo?: string;

  @IsUUID('4')
  @IsOptional()
  departmentId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  session?: string;

  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @IsOptional()
  semester?: number;

  @IsEnum(ShiftDto)
  @IsOptional()
  shift?: ShiftDto;

  @IsEnum(GenderDto)
  @IsOptional()
  gender?: GenderDto;

  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @IsString()
  @IsOptional()
  @MaxLength(10)
  bloodGroup?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  guardianName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  guardianPhone?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  address?: string;
}
