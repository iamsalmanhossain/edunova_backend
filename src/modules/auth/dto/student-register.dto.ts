import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum GenderDto {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export enum ShiftDto {
  FIRST_SHIFT = 'FIRST_SHIFT',
  SECOND_SHIFT = 'SECOND_SHIFT',
}

export class StudentRegisterDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsEmail({}, { message: 'Must provide a valid email address' })
  @IsNotEmpty()
  @MaxLength(255)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(100)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/, {
    message:
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
  })
  password: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  phone?: string;

  @IsUUID('4', { message: 'instituteId must be a valid UUID' })
  @IsNotEmpty()
  instituteId: string;

  @IsUUID('4', { message: 'departmentId must be a valid UUID' })
  @IsNotEmpty()
  departmentId: string;

  @IsString()
  @IsNotEmpty({ message: 'rollNo is required' })
  @MaxLength(50)
  rollNo: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  registrationNo?: string;

  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @IsNotEmpty()
  semester: number;

  @IsEnum(ShiftDto, { message: 'shift must be FIRST_SHIFT or SECOND_SHIFT' })
  @IsNotEmpty()
  shift: ShiftDto;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  session?: string;

  @IsEnum(GenderDto)
  @IsOptional()
  gender?: GenderDto;
}
