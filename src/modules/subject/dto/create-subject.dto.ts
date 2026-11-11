import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSubjectDto {
  @IsUUID('4', { message: 'departmentId must be a valid UUID' })
  @IsNotEmpty()
  departmentId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string; // e.g. "Database Management Systems"

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string; // e.g. "66642"

  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  semester: number; // 1 to 7

  @IsNumber()
  @IsOptional()
  credit?: number;
}
