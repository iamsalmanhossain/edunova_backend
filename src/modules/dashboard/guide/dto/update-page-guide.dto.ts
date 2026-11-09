import {
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  GuideTargetRole,
  PageGuideFaqDto,
  PageGuideSectionDto,
  PageGuideSupportContactDto,
} from './create-page-guide.dto.js';

export class UpdatePageGuideDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsEnum(GuideTargetRole, {
    message: 'targetRole must be one of: TEACHER, STUDENT, ADMIN, ALL',
  })
  targetRole?: GuideTargetRole;

  @IsOptional()
  @IsString()
  badge?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsArray()
  sections?: PageGuideSectionDto[];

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

