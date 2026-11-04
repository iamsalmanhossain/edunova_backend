import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentPolicy } from '../../../authorization/policies/student.policy.js';
import { StudentDashboardService } from './student-dashboard.service.js';

@Controller(['dashboard/student', 'student'])
export class StudentDashboardController {
  constructor(private readonly studentDashboardService: StudentDashboardService) {}

  @Can(StudentPolicy, 'readProfile')
  @Get('overview')
  async getOverview(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('semester') semester?: number,
  ) {
    return this.studentDashboardService.getOverview(user.id, semester);
  }
}
