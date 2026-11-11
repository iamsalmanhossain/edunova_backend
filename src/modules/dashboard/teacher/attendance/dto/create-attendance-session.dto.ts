import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export enum AttendanceStatusDto {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
}

export enum AttendanceTypeDto {
  THEORY = 'THEORY',
  PRACTICAL = 'PRACTICAL',
  LAB = 'LAB',
}

export class AttendanceRecordItemDto {
  @IsUUID('4', { message: 'studentId must be a valid UUID' })
  @IsNotEmpty()
  studentId: string;

  @IsEnum(AttendanceStatusDto, { message: 'status must be PRESENT or ABSENT' })
  @IsNotEmpty()
  status: AttendanceStatusDto;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  remarks?: string;
}

export class CreateAttendanceSessionDto {
  @IsUUID('4', { message: 'subjectId must be a valid UUID' })
  @IsNotEmpty({ message: 'subjectId is required' })
  subjectId: string;

  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @Type(() => Number)
  @IsNotEmpty({ message: 'semester is required' })
  semester: number;

  @IsDateString({}, { message: 'date must be a valid ISO date string (YYYY-MM-DD)' })
  @IsNotEmpty({ message: 'date is required' })
  date: string;

  @IsEnum(AttendanceTypeDto, { message: 'type must be THEORY, PRACTICAL, or LAB' })
  @IsOptional()
  type?: AttendanceTypeDto = AttendanceTypeDto.THEORY;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  remarks?: string;

  @IsOptional()
  @IsString()
  shift?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'records must contain at least one student attendance record' })
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordItemDto)
  records: AttendanceRecordItemDto[];
}
