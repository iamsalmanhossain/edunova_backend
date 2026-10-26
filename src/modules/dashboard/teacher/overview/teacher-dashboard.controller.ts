import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { TeacherPolicy } from '../../../authorization/policies/teacher.policy.js';
import { TeacherDashboardService } from './teacher-dashboard.service.js';

@Controller('dashboard/teacher')
export class TeacherDashboardController {
  constructor(private readonly teacherDashboardService: TeacherDashboardService) {}

  @Can(TeacherPolicy, 'teachClass')
  @Get('overview')
  async getOverview(@CurrentUser() user: AuthenticatedUserContext) {
    return this.teacherDashboardService.getOverview(user.id);
  }
}
