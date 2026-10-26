import { IsOptional, IsString, MaxLength } from 'class-validator';

export class TeacherDecisionDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  rejectionReason?: string;
}
