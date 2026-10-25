import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateInstituteDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(3, { message: 'Institute name must be at least 3 characters long' })
  @MaxLength(150, { message: 'Institute name cannot exceed 150 characters' })
  name: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(2, { message: 'Institute code must be at least 2 characters long' })
  @MaxLength(50, { message: 'Institute code cannot exceed 50 characters' })
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  division: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  district: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  address?: string;

  @IsUrl({}, { message: 'Website must be a valid URL' })
  @IsOptional()
  @MaxLength(255)
  website?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
