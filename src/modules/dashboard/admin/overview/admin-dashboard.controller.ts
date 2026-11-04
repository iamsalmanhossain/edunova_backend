import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { ResultGuideService } from '../../teacher/marks/result-guide.service.js';

@Controller(['dashboard/admin', 'admin'])
export class AdminDashboardController {
  constructor(
    private readonly adminDashboardService: AdminDashboardService,
    private readonly resultGuideService: ResultGuideService,
  ) {}

  @Can(AdminPolicy, 'manageUsers')
  @Get('overview')
  async getOverview(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('instituteId') instituteId?: string,
  ) {
    const targetInstituteId =
      user.role === 'SUPER_ADMIN' ? (instituteId || user.instituteId) : user.instituteId;
    return this.adminDashboardService.getOverview(targetInstituteId);
  }

  /**
   * Admin: View Result Guidelines & API Documentation
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('result-guide')
  async getResultGuide() {
    return this.resultGuideService.getResultGuide();
  }

  /**
   * Admin: Create or Update Result Guidelines & Rules
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('result-guide')
  @HttpCode(HttpStatus.OK)
  async createResultGuide(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Body() dto: any,
    @Req() req: Request,
  ) {
    return this.resultGuideService.updateResultGuide(
      admin,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch('result-guide')
  @HttpCode(HttpStatus.OK)
  async updateResultGuidePatch(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Body() dto: any,
    @Req() req: Request,
  ) {
    return this.resultGuideService.updateResultGuide(
      admin,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('result-guide')
  @HttpCode(HttpStatus.OK)
  async updateResultGuidePut(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Body() dto: any,
    @Req() req: Request,
  ) {
    return this.resultGuideService.updateResultGuide(
      admin,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }
}
