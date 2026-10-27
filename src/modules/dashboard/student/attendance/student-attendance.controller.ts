import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentPolicy } from '../../../authorization/policies/student.policy.js';
import { StudentAttendanceService } from './student-attendance.service.js';

@Controller(['dashboard/student/attendance', 'student/attendance'])
export class StudentAttendanceController {
  constructor(private readonly studentAttendanceService: StudentAttendanceService) {}

  /**
   * 1. Student Personal Attendance Stats & Subject-Wise Percentages
   */
  @Can(StudentPolicy, 'readProfile')
  @Get('my-stats')
  async getMyStats(@CurrentUser() user: AuthenticatedUserContext) {
    return this.studentAttendanceService.getMyStats(user.id);
  }

  /**
   * 2. Student Personal Attendance History Log
   */
  @Can(StudentPolicy, 'readProfile')
  @Get('my-history')
  async getMyHistory(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query()
    query: {
      subjectId?: string;
      type?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    },
  ) {
    return this.studentAttendanceService.getMyHistory(user.id, query);
  }
}
