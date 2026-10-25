import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { GenderDto } from './update-student-profile.dto.js';

export class UpdateTeacherProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  department?: string;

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
