import { Module } from '@nestjs/common';
import { InstitutionStaffController } from './institution-staff.controller.js';
import { InstitutionStaffService } from './institution-staff.service.js';

@Module({
  controllers: [InstitutionStaffController],
  providers: [InstitutionStaffService],
  exports: [InstitutionStaffService],
})
export class InstitutionStaffModule {}
