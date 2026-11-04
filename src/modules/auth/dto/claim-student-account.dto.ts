import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class ClaimStudentAccountDto {
  @IsNotEmpty({ message: 'Department ID is required' })
  @IsUUID('all', { message: 'Department ID must be a valid UUID' })
  departmentId: string;

  @IsNotEmpty({ message: 'Shift is required' })
  @IsEnum(['FIRST_SHIFT', 'SECOND_SHIFT', 'FIRST', 'SECOND'], {
    message: 'Shift must be FIRST_SHIFT, SECOND_SHIFT, FIRST, or SECOND',
  })
  shift: 'FIRST_SHIFT' | 'SECOND_SHIFT' | 'FIRST' | 'SECOND';

  @IsNotEmpty({ message: 'Roll number is required' })
  @IsString({ message: 'Roll number must be a string' })
  rollNo: string;

  @IsOptional()
  @IsString({ message: 'Registration number must be a string' })
  registrationNo?: string;

  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Must be a valid email address' })
  email: string;

  @IsNotEmpty({ message: 'Password is required' })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  name?: string;
}
