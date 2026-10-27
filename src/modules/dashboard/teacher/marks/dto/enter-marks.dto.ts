import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SingleStudentMarkDto {
  @IsUUID('4', { message: 'studentId must be a valid UUID' })
  @IsNotEmpty()
  studentId!: string;

  @IsNumber()
  @Min(0, { message: 'obtainedMarks cannot be negative' })
  @Type(() => Number)
  obtainedMarks!: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class EnterMarksDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SingleStudentMarkDto)
  marks!: SingleStudentMarkDto[];

  @IsBoolean()
  @IsOptional()
  publishImmediately?: boolean = false;
}
