import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export enum GenderDto {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export class UpdateStudentProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(50)
  rollNo?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  department?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  batch?: string;

  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  semester?: number;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  shift?: string;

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
