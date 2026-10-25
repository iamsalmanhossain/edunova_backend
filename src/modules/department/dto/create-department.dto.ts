import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDepartmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string; // e.g. "Computer Science & Technology"

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string; // e.g. "CST" or "68"

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;
}
