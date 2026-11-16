import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InstitutionStaffRole, Shift } from '@prisma/client';

export class CreateInstitutionStaffDto {
  @IsUUID()
  @IsNotEmpty()
  instituteId!: string;

  @IsUUID()
  @IsOptional()
  userId?: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  avatarUrl?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  designation!: string;

  @IsEnum(InstitutionStaffRole)
  @IsNotEmpty()
  role!: InstitutionStaffRole;

  @IsEnum(Shift)
  @IsOptional()
  shift?: Shift;

  @IsBoolean()
  @IsOptional()
  isPublished?: boolean;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  displayOrder?: number;
}
