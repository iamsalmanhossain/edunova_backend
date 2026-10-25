import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateSubjectDto {
  @IsString()
  @IsOptional()
  @MaxLength(120)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  code?: string;

  @IsInt()
  @Min(1)
  @Max(8)
  @IsOptional()
  semester?: number;

  @IsNumber()
  @IsOptional()
  credit?: number;
}
