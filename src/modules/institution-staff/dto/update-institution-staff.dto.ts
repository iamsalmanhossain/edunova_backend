import { PartialType } from '@nestjs/mapped-types';
import { CreateInstitutionStaffDto } from './create-institution-staff.dto.js';

export class UpdateInstitutionStaffDto extends PartialType(
  CreateInstitutionStaffDto,
) {}
