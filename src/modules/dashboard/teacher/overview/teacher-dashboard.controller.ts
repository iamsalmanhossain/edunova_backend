import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { TeacherPolicy } from '../../../authorization/policies/teacher.policy.js';
import { TeacherDashboardService } from './teacher-dashboard.service.js';
import { QueryTeacherStudentsDto } from './dto/query-teacher-students.dto.js';

@Controller(['dashboard/teacher', 'teacher'])
export class TeacherDashboardController {
  constructor(private readonly teacherDashboardService: TeacherDashboardService) {}

  /**
   * Teacher Dashboard Overview:
   * Returns authenticated Teacher profile, authoritative scope, and operational metrics.
   * `totalStudents` counts unique, active students within the Teacher's
   * authorized [instituteId, departmentId, shift] scope.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('overview')
  async getOverview(@CurrentUser() user: AuthenticatedUserContext) {
    return this.teacherDashboardService.getOverview(user.id);
  }

  /**
   * Teacher Student Directory:
   * Returns list of students strictly filtered and scoped within the Teacher's
   * authorized institution, department, and permitted shift.
   * Supports filtering by semester, subject/course, shift, and search term.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('students')
  async getStudents(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryTeacherStudentsDto,
  ) {
    return this.teacherDashboardService.getStudents(user.id, query);
  }
}
