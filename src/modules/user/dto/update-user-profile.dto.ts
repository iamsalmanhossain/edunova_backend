import {
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { UpdateStudentProfileDto } from './update-student-profile.dto.js';
import { UpdateTeacherProfileDto } from './update-teacher-profile.dto.js';

export class UpdateUserProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  phone?: string;

  @IsUrl()
  @IsOptional()
  avatarUrl?: string;

  @ValidateNested()
  @Type(() => UpdateStudentProfileDto)
  @IsOptional()
  studentProfile?: UpdateStudentProfileDto;

  @ValidateNested()
  @Type(() => UpdateTeacherProfileDto)
  @IsOptional()
  teacherProfile?: UpdateTeacherProfileDto;
}
