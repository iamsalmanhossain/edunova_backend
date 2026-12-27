import { PartialType } from '@nestjs/mapped-types';
import { CreateAppLinkDto } from './create-app-link.dto.js';

export class UpdateAppLinkDto extends PartialType(CreateAppLinkDto) {}
