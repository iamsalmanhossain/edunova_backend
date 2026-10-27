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

export class ImportItemDto {
  @IsUUID('4')
  @IsNotEmpty()
  studentId!: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  obtainedMarks!: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class ConfirmImportDto {
  @IsBoolean()
  @IsOptional()
  updateExisting?: boolean = true;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportItemDto)
  records!: ImportItemDto[];
}
