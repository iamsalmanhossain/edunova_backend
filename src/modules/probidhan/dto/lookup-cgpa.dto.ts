import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/**
 * Query parameters for looking up saved semester GPAs by student roll number.
 */
export class LookupCgpaQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'rollNo is required' })
  @MaxLength(50)
  rollNo!: string;

  @IsOptional()
  @IsUUID()
  probidhanId?: string;
}
