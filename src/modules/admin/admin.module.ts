import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { PasswordHasherService } from '../auth/services/password-hasher.service.js';

@Module({
  controllers: [AdminController],
  providers: [AdminService, PasswordHasherService],
  exports: [AdminService],
})
export class AdminModule {}
