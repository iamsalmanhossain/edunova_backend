import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';

import { StudentDashboardController } from './student/overview/student-dashboard.controller.js';
import { StudentDashboardService } from './student/overview/student-dashboard.service.js';

import { TeacherDashboardController } from './teacher/overview/teacher-dashboard.controller.js';
import { TeacherDashboardService } from './teacher/overview/teacher-dashboard.service.js';

import { AdminDashboardController } from './admin/overview/admin-dashboard.controller.js';
import { AdminDashboardService } from './admin/overview/admin-dashboard.service.js';

import { AdminManagementController } from './admin/admin-management/admin-management.controller.js';
import { AdminManagementService } from './admin/admin-management/admin-management.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    StudentDashboardController,
    TeacherDashboardController,
    AdminDashboardController,
    AdminManagementController,
  ],
  providers: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    AdminManagementService,
  ],
  exports: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    AdminManagementService,
  ],
})
export class DashboardModule {}
