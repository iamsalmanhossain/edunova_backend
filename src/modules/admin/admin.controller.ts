import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Request } from 'express';
import { AdminService } from './admin.service.js';
import { TeacherDecisionDto } from './dto/teacher-decision.dto.js';
import { UserStatusDto } from './dto/user-status.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Can(AdminPolicy, 'approveTeacher')
  @Get('teachers/pending')
  async getPendingTeachers(@CurrentUser() admin: AuthenticatedUserContext) {
    return this.adminService.getPendingTeachers(admin);
  }

  @Can(AdminPolicy, 'approveTeacher')
  @Patch('teachers/:teacherId/approve')
  @HttpCode(HttpStatus.OK)
  async approveTeacher(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('teacherId') teacherId: string,
    @Req() req: Request,
  ) {
    return this.adminService.approveTeacher(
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
    return this.adminService.rejectTeacher(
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
    return this.adminService.updateUserStatus(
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
    return this.adminService.getAuditLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      action,
      actorId,
    });
  }

  @Public()
  @Post('bootstrap')
  @HttpCode(HttpStatus.OK)
  async bootstrap() {
    return this.adminService.bootstrapAdmin();
  }
}
