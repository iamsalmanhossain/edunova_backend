import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { TeacherManagementService } from '../teacher-management/teacher-management.service.js';

@Controller('admin')
export class AdminBootstrapController {
  constructor(private readonly teacherManagementService: TeacherManagementService) {}

  @Public()
  @Post('bootstrap')
  @HttpCode(HttpStatus.OK)
  async bootstrap() {
    return this.teacherManagementService.bootstrapAdmin();
  }
}
