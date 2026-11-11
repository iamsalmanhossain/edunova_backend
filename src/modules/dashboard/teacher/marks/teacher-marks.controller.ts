import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { TeacherPolicy } from '../../../authorization/policies/teacher.policy.js';
import { TeacherMarksService } from './teacher-marks.service.js';
import { ResultGuideService } from './result-guide.service.js';
import { SubmitResultDto } from './dto/submit-result.dto.js';
import { BulkSubmitResultsDto } from './dto/bulk-submit-results.dto.js';
import { ImportExcelResultDto } from './dto/import-excel-result.dto.js';
import { QueryTeacherResultsDto } from './dto/query-results.dto.js';
import { PublishResultDto } from './dto/publish-result.dto.js';
import { UpdateMarkDto } from './dto/update-mark.dto.js';
import { ConfirmImportDto } from './dto/confirm-import.dto.js';

@Controller([
  'dashboard/teacher/results',
  'teacher/results',
  'dashboard/teacher/marks',
  'teacher/marks',
  'dashboard/teacher/exams',
  'teacher/exams',
])
export class TeacherMarksController {
  constructor(
    private readonly marksService: TeacherMarksService,
    private readonly resultGuideService: ResultGuideService,
  ) {}

  /**
   * 1. Direct Exam Result Entry (Give Result)
   * Teacher directly enters the exam name, subject, total marks, and student marks in one operation.
   * If `publish: true`, the result is immediately published so students can see it.
   * Multiple exams can be created for the same subject with different exam names.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post()
  @HttpCode(HttpStatus.OK)
  async submitResult(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: SubmitResultDto,
  ) {
    return this.marksService.submitResult(user.id, dto);
  }

  /**
   * 1a. JSON Copy & Paste Result Import
   * Accepts pasted JSON string or object (supports both rollNo and studentId).
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(['paste-json', 'import-json'])
  @HttpCode(HttpStatus.OK)
  async pasteJsonResult(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() payload: any,
  ) {
    return this.marksService.pasteJsonResult(user.id, payload);
  }

  /**
   * 1b. Bulk Submit Multiple Results (JSON)
   * Submit an array of multiple exam results (e.g. CT1, CT2, Midterm) in one single request.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkSubmitResults(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: BulkSubmitResultsDto,
  ) {
    return this.marksService.bulkSubmitResults(user.id, dto);
  }

  /**
   * 1c. Bulk Import Class Results from Excel / CSV Spreadsheet
   * Upload an Excel or CSV file containing Roll No and Marks to auto-create and populate results.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post('import-excel')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    }),
  )
  async importResultsFromExcel(
    @CurrentUser() user: AuthenticatedUserContext,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() meta: ImportExcelResultDto,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Please attach an Excel (.xlsx) or CSV (.csv) file');
    }
    return this.marksService.importResultsFromExcel(user.id, file.buffer, meta);
  }

  /**
   * 2. View/List Results Submitted by Teacher
   * Supports filtering by `subjectId`, `semester`, `session`, `status`, and `search`.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get()
  async getResults(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryTeacherResultsDto,
  ) {
    return this.marksService.getResults(user.id, query);
  }

  /**
   * 2a. Filter Subjects by Semester for Teacher's Department
   * Used in marks entry UI to populate subject dropdown based on selected semester.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('subjects')
  async getTeacherSubjects(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('semester') semester?: string,
    @Query('search') search?: string,
  ) {
    return this.marksService.getTeacherSubjects(user.id, {
      semester: semester ? parseInt(semester, 10) : undefined,
      search,
    });
  }

  /**
   * 2b. Get Eligible Students for Result Entry
   * Returns list of students for the selected semester, session, and shift to enter marks for.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('students')
  async getEligibleStudentsForMarks(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('semester') semester?: string,
    @Query('subjectId') subjectId?: string,
    @Query('session') session?: string,
    @Query('shift') shift?: string,
    @Query('search') search?: string,
  ) {
    return this.marksService.getEligibleMarksStudents(user.id, {
      semester: semester ? parseInt(semester, 10) : 0,
      subjectId,
      session,
      shift,
      search,
    });
  }

  /**
   * 2c. Result Submission Guidelines & API Formatting Guide
   * Explains all result-related endpoints, JSON copy-paste formatting, schema, and rules.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('guide')
  async getResultGuide() {
    return this.resultGuideService.getResultGuide();
  }

  /**
   * 2d. Subject Master Overview (JSON Preview)
   * 1-Click consolidated overview containing total classes, attendance counts, and all exams
   * MUST be declared BEFORE parameterized :id routes to prevent route collisions
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('subject-overview')
  async getSubjectMasterOverview(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId: string,
    @Query('semester') semester?: number,
  ) {
    if (!subjectId) {
      throw new BadRequestException('subjectId query parameter is required');
    }
    return this.marksService.getSubjectMasterOverviewData(user.id, subjectId, semester);
  }

  /**
   * 2e. 1-Click Master Semester & Subject Overview PDF
   * Complete Tabular PDF with Total Classes, Present/Absent, and All Exam Marks
   * MUST be declared BEFORE parameterized :id routes to prevent route collisions
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('subject-overview/pdf')
  async downloadSubjectMasterOverviewPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId: string,
    @Query('semester') semester?: number,
    @Query('download') download?: string,
    @Res() res?: Response,
  ) {
    if (!subjectId) {
      throw new BadRequestException('subjectId query parameter is required');
    }
    const { buffer, fileName } = await this.marksService.downloadSubjectMasterOverviewPdf(
      user.id,
      subjectId,
      semester,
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
   * 3. Publish or Unpublish a Result
   * Sets status to `PUBLISHED` (visible to students) or `DRAFT`.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch(':id/publish')
  async updatePublicationStatus(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: PublishResultDto,
  ) {
    return this.marksService.updatePublicationStatus(user.id, id, dto);
  }

  /**
   * 4. Get Complete Result Details / Sheet for a specific Exam Result
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':id')
  async getResultDetails(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.marksService.getResultDetails(user.id, id);
  }

  /**
   * 5. Update a Single Student's Mark within a Result
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch([':id/students/:studentId', ':id/marks/:studentId'])
  async updateSingleMark(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @Body() dto: UpdateMarkDto,
  ) {
    return this.marksService.updateSingleMark(user.id, id, studentId, dto);
  }

  /**
   * 6. Delete a Result
   */
  @Can(TeacherPolicy, 'teachClass')
  @Delete(':id')
  async deleteResult(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.marksService.deleteResult(user.id, id);
  }

  /**
   * 7. Download Complete Class Result Sheet as PDF
   * Defaults to inline viewing for seamless rendering on mobile & desktop browsers.
   * Add ?download=true to force binary file download.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':id/pdf')
  @HttpCode(HttpStatus.OK)
  async downloadClassPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.marksService.downloadClassResultPdf(
      user.id,
      id,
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

  /**
   * 8. Download Complete Class Result Sheet as Excel (.xlsx)
   * Sends authoritative Office OpenXML spreadsheet headers for direct opening in Excel/Google Sheets.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':id/excel')
  @HttpCode(HttpStatus.OK)
  async downloadClassExcel(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.marksService.downloadClassResultExcel(
      user.id,
      id,
    );
    const safeFileName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '_');

    res.status(HttpStatus.OK);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${safeFileName}"; filename*="UTF-8''${encodeURIComponent(safeFileName)}"`,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });
    return res.end(buffer);
  }

  /**
   * 9. Download Individual Student Result Sheet as PDF
   * Defaults to inline viewing for instant rendering on mobile and desktop.
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':id/students/:studentId/pdf')
  @HttpCode(HttpStatus.OK)
  async downloadStudentPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.marksService.downloadStudentResultPdf(
      user.id,
      id,
      studentId,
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

  /**
   * 10. Download Sample Import Template (Excel or CSV)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':id/template')
  @HttpCode(HttpStatus.OK)
  async downloadTemplate(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Res() res: Response,
  ) {
    const { buffer, fileName, mimeType } = await this.marksService.getImportTemplate(
      user.id,
      id,
      format === 'csv' ? 'csv' : 'xlsx',
    );
    const safeFileName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '_');

    res.status(HttpStatus.OK);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `attachment; filename="${safeFileName}"; filename*="UTF-8''${encodeURIComponent(safeFileName)}"`,
      'Content-Length': buffer.length.toString(),
      'Cache-Control': 'private, max-age=0, must-revalidate',
    });

    return res.end(buffer);
  }

  /**
   * 11. Upload File and Preview Bulk Marks Import
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(':id/import/preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
    }),
  )
  async previewImport(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Please upload a valid Excel (.xlsx) or CSV file');
    }
    return this.marksService.previewImport(user.id, id, file.buffer);
  }

  /**
   * 12. Confirm Bulk Marks Import
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(':id/import/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmImport(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: ConfirmImportDto,
  ) {
    return this.marksService.confirmImport(user.id, id, dto);
  }
}
