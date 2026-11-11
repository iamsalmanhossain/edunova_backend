import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ResultPublicationStatus } from '@prisma/client';

export class QueryExamsDto {
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  @IsOptional()
  @Type(() => Number)
  semester?: number;

  @IsUUID('4')
  @IsOptional()
  subjectId?: string;

  @IsString()
  @IsOptional()
  session?: string;

  @IsEnum(ResultPublicationStatus)
  @IsOptional()
  status?: ResultPublicationStatus;

  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}
