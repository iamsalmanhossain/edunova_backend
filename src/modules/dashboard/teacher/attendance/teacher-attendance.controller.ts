import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { TeacherPolicy } from '../../../authorization/policies/teacher.policy.js';
import { TeacherAttendanceService } from './teacher-attendance.service.js';
import { GetAttendanceStudentsDto } from './dto/get-attendance-students.dto.js';
import { CreateAttendanceSessionDto } from './dto/create-attendance-session.dto.js';
import { QueryAttendanceHistoryDto } from './dto/query-attendance-history.dto.js';
import { PreEnrollStudentsDto } from './dto/pre-enroll-students.dto.js';

@Controller(['dashboard/teacher/attendance', 'teacher/attendance'])
export class TeacherAttendanceController {
  constructor(private readonly attendanceService: TeacherAttendanceService) {}

  /**
   * Pre-enroll / Add students (single or bulk) for attendance taking before student signs up.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post('students/pre-enroll')
  @HttpCode(HttpStatus.CREATED)
  async preEnrollStudents(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: PreEnrollStudentsDto,
  ) {
    return this.attendanceService.preEnrollStudents(user.id, dto);
  }

  /**
   * 1. Simple Attendance Selection:
   * Teacher provides only semester & subjectId.
   * Backend derives Institute, Department, Shift, and returns eligible students.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('students')
  async getEligibleStudents(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: GetAttendanceStudentsDto,
  ) {
    return this.attendanceService.getEligibleStudents(user.id, query);
  }

  /**
   * 2. Submit Attendance Session:
   * Saves attendance records (PRESENT / ABSENT).
   * Validates duplicate sessions, enrollment scope, and student IDs.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post('sessions')
  @HttpCode(HttpStatus.CREATED)
  async createSession(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: CreateAttendanceSessionDto,
  ) {
    return this.attendanceService.createSession(user.id, dto);
  }

  /**
   * 3. View Teacher's Attendance History:
   * Lists past attendance sessions filtered by subject, semester, or date range.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('sessions')
  async getSessionsHistory(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryAttendanceHistoryDto,
  ) {
    return this.attendanceService.getSessionsHistory(user.id, query);
  }

  /**
   * 4. View Attendance Session Details:
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('sessions/:sessionId')
  async getSessionById(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('sessionId') sessionId: string,
  ) {
    return this.attendanceService.getSessionById(user.id, sessionId);
  }

  /**
   * 5. Teacher Attendance Overview / Stats:
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('stats')
  async getTeacherStats(@CurrentUser() user: AuthenticatedUserContext) {
    return this.attendanceService.getTeacherStats(user.id);
  }
}
