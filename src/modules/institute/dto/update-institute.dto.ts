import { PartialType } from '@nestjs/mapped-types';
import { CreateInstituteDto } from './create-institute.dto.js';

export class UpdateInstituteDto extends PartialType(CreateInstituteDto) {}
