import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentManagementService } from './student-management.service.js';
import { QueryAdminStudentsDto } from './dto/query-admin-students.dto.js';

@Controller('dashboard/admin')
export class StudentManagementController {
  constructor(private readonly studentManagementService: StudentManagementService) {}

  @Can(AdminPolicy, 'manageUsers')
  @Get('students')
  async getAllStudents(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Query() query: QueryAdminStudentsDto,
  ) {
    return this.studentManagementService.getAllStudents(admin, query);
  }
}
