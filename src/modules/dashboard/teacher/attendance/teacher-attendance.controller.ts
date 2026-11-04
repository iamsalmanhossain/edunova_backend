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
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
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
   * 4b. Update Attendance Session Records (Present/Absent modification):
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch('sessions/:sessionId')
  async updateSession(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('sessionId') sessionId: string,
    @Body() dto: { remarks?: string; records: { studentId: string; status: 'PRESENT' | 'ABSENT'; remarks?: string }[] },
  ) {
    return this.attendanceService.updateSession(user.id, sessionId, dto);
  }

  /**
   * 5. Teacher Attendance Overview / Stats:
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('stats')
  async getTeacherStats(@CurrentUser() user: AuthenticatedUserContext) {
    return this.attendanceService.getTeacherStats(user.id);
  }

  /**
   * 6. Date-wise Attendance Register (JSON Preview):
   * Subject + Semester multi-date matrix with student-by-student presence counts
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('register')
  async getAttendanceRegister(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId: string,
    @Query('semester') semester?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.attendanceService.getAttendanceRegisterData(user.id, {
      subjectId,
      semester,
      startDate,
      endDate,
    });
  }

  /**
   * 7. Download Date-wise Attendance Register PDF (Landscape)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('register/pdf')
  async downloadAttendanceRegisterPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId: string,
    @Query('semester') semester?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('download') download?: string,
    @Res() res?: Response,
  ) {
    const { buffer, fileName } = await this.attendanceService.downloadAttendanceRegisterPdf(
      user.id,
      { subjectId, semester, startDate, endDate },
    );
    const disposition = download === 'true' ? 'attachment' : 'inline';
    const safeFileName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '_');

    res!.status(HttpStatus.OK);
    res!.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${safeFileName}"; filename*="UTF-8''${encodeURIComponent(safeFileName)}"`,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });
    return res!.end(buffer);
  }

  /**
   * 8. Download Date-wise Attendance Register Excel (.xlsx)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('register/excel')
  async downloadAttendanceRegisterExcel(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId: string,
    @Query('semester') semester?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Res() res?: Response,
  ) {
    const { buffer, fileName } = await this.attendanceService.downloadAttendanceRegisterExcel(
      user.id,
      { subjectId, semester, startDate, endDate },
    );
    const safeFileName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '_');

    res!.status(HttpStatus.OK);
    res!.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${safeFileName}"; filename*="UTF-8''${encodeURIComponent(safeFileName)}"`,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });
    return res!.end(buffer);
  }
}
