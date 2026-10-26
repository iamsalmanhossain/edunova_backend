import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UserModule } from '../user/user.module.js';

import { StudentDashboardController } from './student/overview/student-dashboard.controller.js';
import { StudentDashboardService } from './student/overview/student-dashboard.service.js';

import { TeacherDashboardController } from './teacher/overview/teacher-dashboard.controller.js';
import { TeacherDashboardService } from './teacher/overview/teacher-dashboard.service.js';

import { AdminDashboardController } from './admin/overview/admin-dashboard.controller.js';
import { AdminDashboardService } from './admin/overview/admin-dashboard.service.js';

import { TeacherManagementController } from './admin/teacher-management/teacher-management.controller.js';
import { TeacherManagementService } from './admin/teacher-management/teacher-management.service.js';

import { StudentManagementController } from './admin/student-management/student-management.controller.js';
import { StudentManagementService } from './admin/student-management/student-management.service.js';

import { AdminBootstrapController } from './admin/bootstrap/bootstrap.controller.js';

@Module({
  imports: [AuthModule, UserModule],
  controllers: [
    StudentDashboardController,
    TeacherDashboardController,
    AdminDashboardController,
    TeacherManagementController,
    StudentManagementController,
    AdminBootstrapController,
  ],
  providers: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    TeacherManagementService,
    StudentManagementService,
  ],
  exports: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    TeacherManagementService,
    StudentManagementService,
  ],
})
export class DashboardModule {}
