import {
  BadRequestException,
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
import { CreateExamDto } from './dto/create-exam.dto.js';
import { EnterMarksDto } from './dto/enter-marks.dto.js';
import { UpdateMarkDto } from './dto/update-mark.dto.js';
import { QueryExamsDto } from './dto/query-exams.dto.js';
import { PublishResultDto } from './dto/publish-result.dto.js';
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
  constructor(private readonly marksService: TeacherMarksService) {}

  /**
   * 1. Create an Exam / Assessment
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createExam(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: CreateExamDto,
  ) {
    return this.marksService.createExam(user.id, dto);
  }

  /**
   * 2. List Exams for Teacher's Class Scope
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get()
  async getExams(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: QueryExamsDto,
  ) {
    return this.marksService.getExams(user.id, query);
  }

  /**
   * 3. Download Sample Import Template (Excel or CSV)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':examId/template')
  async downloadTemplate(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Res() res: Response,
  ) {
    const { buffer, fileName, mimeType } = await this.marksService.getImportTemplate(
      user.id,
      examId,
      format === 'csv' ? 'csv' : 'xlsx',
    );

    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  /**
   * 4. Upload File and Preview Bulk Marks Import
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(':examId/import/preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
    }),
  )
  async previewImport(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Please upload a valid Excel (.xlsx) or CSV file');
    }
    return this.marksService.previewImport(user.id, examId, file.buffer);
  }

  /**
   * 5. Confirm Bulk Marks Import
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(':examId/import/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmImport(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Body() dto: ConfirmImportDto,
  ) {
    return this.marksService.confirmImport(user.id, examId, dto);
  }

  /**
   * 6. Download Complete Class Result Sheet as PDF
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':examId/pdf')
  async downloadClassPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Res() res: Response,
  ) {
    const pdfBuffer = await this.marksService.downloadClassResultPdf(user.id, examId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Class_Result_${examId}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  }

  /**
   * 7. Download Complete Class Result Sheet as Excel (.xlsx)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':examId/excel')
  async downloadClassExcel(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.marksService.downloadClassResultExcel(
      user.id,
      examId,
    );
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  /**
   * 8. Download Individual Student Result Sheet as PDF
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':examId/students/:studentId/pdf')
  async downloadStudentPdf(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Param('studentId') studentId: string,
    @Res() res: Response,
  ) {
    const pdfBuffer = await this.marksService.downloadStudentResultPdf(
      user.id,
      examId,
      studentId,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Student_Result_${studentId}.pdf"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  }

  /**
   * 9. Publish or Unpublish Result
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch(':examId/publish')
  async updatePublicationStatus(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Body() dto: PublishResultDto,
  ) {
    return this.marksService.updatePublicationStatus(user.id, examId, dto);
  }

  /**
   * 10. Enter/Save Marks for an Exam (Single or Batch)
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(':examId/marks')
  @HttpCode(HttpStatus.OK)
  async enterMarks(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Body() dto: EnterMarksDto,
  ) {
    return this.marksService.enterMarks(user.id, examId, dto);
  }

  /**
   * 11. Update a Single Student's Mark
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch(':examId/marks/:studentId')
  async updateSingleMark(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
    @Param('studentId') studentId: string,
    @Body() dto: UpdateMarkDto,
  ) {
    return this.marksService.updateSingleMark(user.id, examId, studentId, dto);
  }

  /**
   * 12. Get Exam Details with Students Marks Table
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get(':examId')
  async getExamDetails(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('examId') examId: string,
  ) {
    return this.marksService.getExamDetailsWithStudents(user.id, examId);
  }
}
