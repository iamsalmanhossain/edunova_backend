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
import { TeacherManagementService } from './teacher-management.service.js';
import { TeacherDecisionDto } from './dto/teacher-decision.dto.js';
import { UserStatusDto } from './dto/user-status.dto.js';
import { QueryAdminTeachersDto } from './dto/query-admin-teachers.dto.js';
import { UpdateUserProfileDto } from '../../../user/dto/update-user-profile.dto.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';

@Controller(['dashboard/admin', 'admin'])
export class TeacherManagementController {
  constructor(private readonly teacherManagementService: TeacherManagementService) {}

  @Can(AdminPolicy, 'manageUsers')
  @Get('teachers')
  async getAllTeachers(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Query() query: QueryAdminTeachersDto,
  ) {
    return this.teacherManagementService.getAllTeachers(admin, query);
  }

  @Can(AdminPolicy, 'approveTeacher')
  @Get('teachers/pending')
  async getPendingTeachers(@CurrentUser() admin: AuthenticatedUserContext) {
    return this.teacherManagementService.getPendingTeachers(admin);
  }

  @Can(AdminPolicy, 'approveTeacher')
  @Patch('teachers/:teacherId/approve')
  @HttpCode(HttpStatus.OK)
  async approveTeacher(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('teacherId') teacherId: string,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.approveTeacher(
      admin,
      teacherId,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'approveTeacher')
  @Patch('teachers/:teacherId/reject')
  @HttpCode(HttpStatus.OK)
  async rejectTeacher(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('teacherId') teacherId: string,
    @Body() dto: TeacherDecisionDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.rejectTeacher(
      admin,
      teacherId,
      dto.rejectionReason,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch('users/:userId/status')
  @HttpCode(HttpStatus.OK)
  async updateUserStatus(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
    @Body() dto: UserStatusDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateUserStatus(
      admin,
      userId,
      dto.status,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Get('audit-logs')
  async getAuditLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
  ) {
    return this.teacherManagementService.getAuditLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      action,
      actorId,
    });
  }

  @Can(AdminPolicy, 'manageUsers')
  @Get('teachers/:id')
  async getTeacherById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.teacherManagementService.getTeacherById(admin, id);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch('teachers/:id')
  async updateTeacherById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateTeacherById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('teachers/:id')
  async updateTeacherByIdPut(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateTeacherById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post('teachers/:id')
  async updateTeacherByIdPost(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateTeacherById(
      admin,
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Get('users/:userId')
  async getUserById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
  ) {
    return this.teacherManagementService.getUserById(admin, userId);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch('users/:userId')
  async updateUserById(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateUserById(
      admin,
      userId,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('users/:userId')
  async updateUserByIdPut(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateUserById(
      admin,
      userId,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post('users/:userId')
  async updateUserByIdPost(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.updateUserById(
      admin,
      userId,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Delete('teachers/:id')
  @HttpCode(HttpStatus.OK)
  async deleteTeacher(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.deleteTeacher(
      admin,
      id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Delete('users/:userId')
  @HttpCode(HttpStatus.OK)
  async deleteUser(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('userId') userId: string,
    @Req() req: Request,
  ) {
    return this.teacherManagementService.deleteTeacher(
      admin,
      userId,
      req.ip,
      req.headers['user-agent'],
    );
  }

}
