import { plainToInstance } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @Min(1)
  @IsOptional()
  PORT: number = 5000;

  @IsString()
  @IsOptional()
  API_PREFIX: string = 'api';

  @IsString()
  DATABASE_URL: string;

  @IsString()
  @IsOptional()
  REDIS_URL: string = 'redis://127.0.0.1:6379';

  @IsString()
  @IsOptional()
  REDIS_KEY_PREFIX: string = 'ims:';

  @IsString()
  @MinLength(32, {
    message: 'AUTH_ACCESS_TOKEN_SECRET must be at least 32 characters long',
  })
  AUTH_ACCESS_TOKEN_SECRET: string;

  @IsString()
  @IsOptional()
  AUTH_ACCESS_TOKEN_TTL: string = '15m';

  @IsString()
  @IsOptional()
  AUTH_REFRESH_TOKEN_TTL: string = '7d';

  @IsString()
  @IsOptional()
  AUTH_ISSUER: string = 'edunova-backend';

  @IsString()
  @IsOptional()
  AUTH_AUDIENCE: string = 'edunova-frontend';

  @IsString()
  @MinLength(16, {
    message: 'EMAIL_OTP_PEPPER must be at least 16 characters long',
  })
  EMAIL_OTP_PEPPER: string;

  @IsInt()
  @Min(30)
  @IsOptional()
  EMAIL_OTP_TTL_SECONDS: number = 120;

  @IsInt()
  @Min(10)
  @IsOptional()
  EMAIL_OTP_RESEND_COOLDOWN_SECONDS: number = 60;

  @IsInt()
  @Min(1)
  @IsOptional()
  EMAIL_OTP_MAX_ATTEMPTS: number = 5;

  @IsInt()
  @Min(4)
  @IsOptional()
  EMAIL_OTP_LENGTH: number = 6;

  @IsString()
  @IsOptional()
  SMTP_HOST?: string;

  @IsInt()
  @IsOptional()
  SMTP_PORT: number = 587;

  @IsBoolean()
  @IsOptional()
  SMTP_SECURE: boolean = false;

  @IsString()
  @IsOptional()
  SMTP_USER?: string;

  @IsString()
  @IsOptional()
  SMTP_PASSWORD?: string;

  @IsString()
  @IsOptional()
  EMAIL_FROM: string = 'no-reply@edunova.ac.bd';

  @IsString()
  @IsOptional()
  EMAIL_FROM_NAME: string = 'Edunova Institute Management System';

  @IsString()
  @IsOptional()
  CORS_ORIGINS: string = 'http://localhost:3000';

  @IsInt()
  @Min(1)
  @IsOptional()
  THROTTLE_TTL_SECONDS: number = 60;

  @IsInt()
  @Min(1)
  @IsOptional()
  THROTTLE_LIMIT: number = 100;

  @IsInt()
  @Min(1)
  @IsOptional()
  AUTH_THROTTLE_LIMIT: number = 5;

  @IsInt()
  @Min(1)
  @IsOptional()
  OTP_THROTTLE_LIMIT: number = 3;

  @IsBoolean()
  @IsOptional()
  ADMIN_BOOTSTRAP_ENABLED: boolean = false;

  @IsString()
  @IsOptional()
  ADMIN_BOOTSTRAP_EMAIL?: string;

  @IsString()
  @IsOptional()
  ADMIN_BOOTSTRAP_PASSWORD?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_KEY?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_SECRET?: string;

  @IsString()
  @IsOptional()
  BACKUP_ENCRYPTION_KEY?: string;

  @IsString()
  @IsOptional()
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;

  @IsString()
  @IsOptional()
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string;

  @IsString()
  @IsOptional()
  GOOGLE_DRIVE_BACKUP_FOLDER_ID?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_SECRET?: string;

  @IsString()
  @IsOptional()
  GOOGLE_REFRESH_TOKEN?: string;

  @IsString()
  @IsOptional()
  PG_DUMP_PATH?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  BACKUP_RETENTION_DAYS: number = 30;

  @IsInt()
  @Min(1)
  @IsOptional()
  AUDIT_LOG_RETENTION_DAYS: number = 7;
}

export function validateEnvironment(config: Record<string, unknown>) {
  const transformed = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(transformed, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const errorDetails = errors
      .map((e) => {
        const constraints = e.constraints ? Object.values(e.constraints).join(', ') : 'Invalid';
        return `  - ${e.property}: ${constraints}`;
      })
      .join('\n');
    throw new Error(`Environment validation failed:\n${errorDetails}`);
  }

  return transformed;
}
