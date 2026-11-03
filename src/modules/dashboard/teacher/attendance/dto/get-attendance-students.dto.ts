import { Shift } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class GetAttendanceStudentsDto {
  @IsInt()
  @Min(1)
  @Max(8)
  @Type(() => Number)
  @IsOptional()
  semester?: number;

  @IsString()
  @IsOptional()
  semesterId?: string;

  @IsUUID('4', { message: 'subjectId must be a valid UUID' })
  @IsNotEmpty({ message: 'subjectId is required' })
  subjectId: string;

  @IsEnum(Shift)
  @IsOptional()
  shift?: Shift;
}
