import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentPolicy } from '../../../authorization/policies/student.policy.js';
import { StudentResultService } from './student-result.service.js';
import { QueryStudentResultsDto } from './dto/query-student-results.dto.js';
import { UpsertStudentResultDto } from './dto/upsert-student-result.dto.js';
import { QueryStudentPerformanceDto } from './dto/query-student-performance.dto.js';
import { SelectStudentProbidhanDto } from './dto/select-student-probidhan.dto.js';

@Controller(['dashboard/student/results', 'student/results'])
export class StudentResultController {
  constructor(private readonly studentResultService: StudentResultService) {}

  /**
   * 1. View My Published Results
   */
  @Can(StudentPolicy, 'readProfile')
  @Get()
  async getMyResults(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryStudentResultsDto,
  ) {
    return this.studentResultService.getMyResults(user.id, query);
  }

  /**
   * 1b. Submit or Update Semester GPA (Upsert)
   */
  @Can(StudentPolicy, 'updateProfile')
  @Post()
  @HttpCode(HttpStatus.OK)
  async upsertSemesterResult(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: UpsertStudentResultDto,
  ) {
    return this.studentResultService.upsertSemesterResult(user.id, dto);
  }

  /**
   * 1b-2. Select or Switch Student's Active Probidhan
   */
  @Can(StudentPolicy, 'updateProfile')
  @Patch('probidhan')
  @HttpCode(HttpStatus.OK)
  async selectProbidhan(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: SelectStudentProbidhanDto,
  ) {
    return this.studentResultService.selectProbidhan(user.id, dto);
  }

  /**
   * 1c. Fetch All Saved Semester GPAs + Actual/Projected CGPA & Performance Analytics
   */
  @Can(StudentPolicy, 'readProfile')
  @Get('performance')
  async getPerformance(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryStudentPerformanceDto,
  ) {
    return this.studentResultService.getPerformance(user.id, query);
  }

  /**
   * 1d. Delete/Reset a Specific Semester's GPA Entry
   */
  @Can(StudentPolicy, 'updateProfile')
  @Delete(':semester')
  @HttpCode(HttpStatus.OK)
  async deleteSemesterResult(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('semester', ParseIntPipe) semester: number,
  ) {
    return this.studentResultService.deleteSemesterResult(user.id, semester);
  }

  /**
   * 2. View Individual Result Details
   */
  @Can(StudentPolicy, 'readProfile')
  @Get(':examId')
  async getMyResultDetails(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
  ) {
    return this.studentResultService.getMyResultDetails(user.id, examId);
  }

  /**
   * 3. Download / View My Result PDF
   * Defaults to inline viewing on desktop and mobile. Add ?download=true to force download.
   */
  @Can(StudentPolicy, 'readProfile')
  @Get(':examId/pdf')
  @HttpCode(HttpStatus.OK)
  async downloadMyResultPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.studentResultService.downloadMyResultPdf(
      user.id,
      examId,
    );
    const disposition = download === 'true' ? 'attachment' : 'inline';
    const safeFileName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '_');

    res.status(HttpStatus.OK);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${safeFileName}"; filename*="UTF-8''${encodeURIComponent(safeFileName)}"`,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });
    return res.end(buffer);
  }
}
