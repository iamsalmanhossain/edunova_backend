import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UserModule } from '../user/user.module.js';
import { ProbidhanModule } from '../probidhan/probidhan.module.js';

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

import { TeacherAttendanceController } from './teacher/attendance/teacher-attendance.controller.js';
import { TeacherAttendanceService } from './teacher/attendance/teacher-attendance.service.js';

import { StudentAttendanceController } from './student/attendance/student-attendance.controller.js';
import { StudentAttendanceService } from './student/attendance/student-attendance.service.js';

import { TeacherMarksController } from './teacher/marks/teacher-marks.controller.js';
import { TeacherMarksService } from './teacher/marks/teacher-marks.service.js';
import { ResultGuideService } from './teacher/marks/result-guide.service.js';

import { StudentResultController } from './student/results/student-result.controller.js';
import { StudentResultService } from './student/results/student-result.service.js';

import { ClassDiaryController } from './diary/class-diary.controller.js';
import { ClassDiaryService } from './diary/class-diary.service.js';

import { PageGuideController } from './guide/page-guide.controller.js';
import { PageGuideService } from './guide/page-guide.service.js';

import { NotificationController } from './notification/notification.controller.js';
import { NotificationService } from './notification/notification.service.js';

@Module({
  imports: [AuthModule, UserModule, ProbidhanModule],
  controllers: [
    StudentDashboardController,
    TeacherDashboardController,
    AdminDashboardController,
    TeacherManagementController,
    StudentManagementController,
    AdminBootstrapController,
    TeacherAttendanceController,
    StudentAttendanceController,
    TeacherMarksController,
    StudentResultController,
    ClassDiaryController,
    PageGuideController,
    NotificationController,
  ],
  providers: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    TeacherManagementService,
    StudentManagementService,
    TeacherAttendanceService,
    StudentAttendanceService,
    TeacherMarksService,
    ResultGuideService,
    StudentResultService,
    ClassDiaryService,
    PageGuideService,
    NotificationService,
  ],
  exports: [
    StudentDashboardService,
    TeacherDashboardService,
    AdminDashboardService,
    TeacherManagementService,
    StudentManagementService,
    TeacherAttendanceService,
    StudentAttendanceService,
    TeacherMarksService,
    ResultGuideService,
    StudentResultService,
    ClassDiaryService,
    PageGuideService,
    NotificationService,
  ],
})
export class DashboardModule {}
