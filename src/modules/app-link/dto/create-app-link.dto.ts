import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class CreateAppLinkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  versionName!: string;

  @IsUrl({ require_protocol: true })
  @IsNotEmpty()
  downloadUrl!: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  platform?: string;

  @IsString()
  @IsOptional()
  releaseNotes?: string;

  @IsBoolean()
  @IsOptional()
  isLatest?: boolean;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
