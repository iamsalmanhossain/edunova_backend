import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export enum GuideTargetRole {
  TEACHER = 'TEACHER',
  STUDENT = 'STUDENT',
  ADMIN = 'ADMIN',
  ALL = 'ALL',
}

export class PageGuideSectionDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  description: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  steps?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tips?: string[];

  @IsOptional()
  @IsString()
  warning?: string;
}

export class PageGuideFaqDto {
  @IsNotEmpty()
  @IsString()
  question: string;

  @IsNotEmpty()
  @IsString()
  answer: string;
}

export class PageGuideSupportContactDto {
  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  office?: string;
}

export class CreatePageGuideDto {
  @IsNotEmpty()
  @IsString()
  pageKey: string;

  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsEnum(GuideTargetRole, {
    message: 'targetRole must be one of: TEACHER, STUDENT, ADMIN, ALL',
  })
  targetRole: GuideTargetRole;

  @IsNotEmpty()
  @IsString()
  badge: string;

  @IsNotEmpty()
  @IsString()
  summary: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsArray()
  sections: PageGuideSectionDto[];

  @IsOptional()
  @IsArray()
  quickFaq?: PageGuideFaqDto[];

  @IsOptional()
  @IsArray()
  faqs?: PageGuideFaqDto[];

  @IsOptional()
  @IsObject()
  supportContact?: PageGuideSupportContactDto;
}

