import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { StudentPolicy } from '../../../authorization/policies/student.policy.js';
import { StudentResultService } from './student-result.service.js';
import { QueryStudentResultsDto } from './dto/query-student-results.dto.js';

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
  async downloadMyResultPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Query('download') download: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const pdfBuffer = await this.studentResultService.downloadMyResultPdf(user.id, examId);
    const disposition = download === 'true' ? 'attachment' : 'inline';
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="My_Result_${examId}.pdf"`,
      'Content-Length': pdfBuffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });
    return new StreamableFile(pdfBuffer);
  }
}
