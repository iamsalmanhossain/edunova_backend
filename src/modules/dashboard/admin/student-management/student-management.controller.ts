import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Request } from 'express';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentManagementService } from './student-management.service.js';
import { QueryAdminStudentsDto } from './dto/query-admin-students.dto.js';
import { UpdateUserProfileDto } from '../../../user/dto/update-user-profile.dto.js';

@Controller(['dashboard/admin', 'admin'])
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

  @Can(AdminPolicy, 'manageUsers')
  @Get('students/:id')
  async getStudentById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.studentManagementService.getStudentById(admin, id);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch('students/:id')
  async updateStudentById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.studentManagementService.updateStudentById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('students/:id')
  async updateStudentByIdPut(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.studentManagementService.updateStudentById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post('students/:id')
  async updateStudentByIdPost(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.studentManagementService.updateStudentById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Delete('students/:id')
  @HttpCode(HttpStatus.OK)
  async deleteStudent(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.studentManagementService.deleteStudent(
      admin,
      id,
      req.ip,
      req.headers['user-agent'],
    );
  }
}
