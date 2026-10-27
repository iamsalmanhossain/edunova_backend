import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PreEnrollStudentItemDto {
  @IsNotEmpty({ message: 'Student name is required' })
  @IsString({ message: 'Student name must be a string' })
  name: string;

  @IsNotEmpty({ message: 'Roll number is required' })
  @IsString({ message: 'Roll number must be a string' })
  rollNo: string;

  @IsOptional()
  @IsString({ message: 'Registration number must be a string' })
  registrationNo?: string;

  @IsOptional()
  @IsString({ message: 'Phone number must be a string' })
  phone?: string;

  @IsOptional()
  @IsEnum(['MALE', 'FEMALE', 'OTHER'], {
    message: 'Gender must be MALE, FEMALE, or OTHER',
  })
  gender?: 'MALE' | 'FEMALE' | 'OTHER';

  @IsOptional()
  @IsString()
  guardianName?: string;

  @IsOptional()
  @IsString()
  guardianPhone?: string;
}

export class PreEnrollStudentsDto {
  @IsNotEmpty({ message: 'Semester is required' })
  @IsInt({ message: 'Semester must be an integer' })
  @Min(1, { message: 'Semester must be between 1 and 8' })
  @Max(8, { message: 'Semester must be between 1 and 8' })
  @Type(() => Number)
  semester: number;

  @IsOptional()
  @IsString({ message: 'Session must be a string (e.g. 2024-25)' })
  session?: string;

  @IsArray({ message: 'Students list must be an array' })
  @ArrayMinSize(1, { message: 'At least one student must be provided' })
  @ValidateNested({ each: true })
  @Type(() => PreEnrollStudentItemDto)
  students: PreEnrollStudentItemDto[];
}
