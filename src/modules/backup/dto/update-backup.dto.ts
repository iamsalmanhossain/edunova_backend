import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateBackupDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

