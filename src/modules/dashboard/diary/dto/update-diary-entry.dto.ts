import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateDiaryEntryDto {
  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7, { message: 'semester must not be greater than 7' })
  semester?: number;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  chapter?: string;

  @IsOptional()
  @IsString()
  topicsTaught?: string;

  @IsOptional()
  @IsString()
  nextClassPlan?: string;

  @IsOptional()
  @IsString()
  classNoteUrl?: string;

  @IsOptional()
  @IsString()
  classNoteTitle?: string;

  @IsOptional()
  @IsBoolean()
  hasExam?: boolean;

  @IsOptional()
  @IsString()
  examTitle?: string;

  @IsOptional()
  @IsString()
  examDate?: string;

  @IsOptional()
  @IsString()
  examType?: string;

  @IsOptional()
  @IsString()
  examSyllabus?: string;
}
