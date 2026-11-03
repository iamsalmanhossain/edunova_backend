import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

@Controller(['dashboard/admin', 'admin'])
export class AdminDashboardController {
  constructor(private readonly adminDashboardService: AdminDashboardService) {}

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
}
