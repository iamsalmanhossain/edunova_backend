import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Put,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';
import { TeacherPolicy } from '../../authorization/policies/teacher.policy.js';
import { StudentPolicy } from '../../authorization/policies/student.policy.js';
import { ClassDiaryService } from './class-diary.service.js';
import { CreateDiaryEntryDto } from './dto/create-diary-entry.dto.js';
import { UpdateDiaryEntryDto } from './dto/update-diary-entry.dto.js';

@Controller(['dashboard', 'api/v1/dashboard'])
export class ClassDiaryController {
  constructor(private readonly diaryService: ClassDiaryService) {}

  /**
   * 1. Teacher publishes Class Diary / Lecture Notes / Exam Alert
   */
  @Can(TeacherPolicy, 'teachClass')
  @Post(['teacher/diary', 'diary'])
  @HttpCode(HttpStatus.CREATED)
  async createDiaryEntry(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: CreateDiaryEntryDto,
  ) {
    return this.diaryService.createDiaryEntry(user.id, dto);
  }

  /**
   * 2. Teacher views their posted diary logs
   */
  @Can(TeacherPolicy, 'teachClass')
  @Get('teacher/diary')
  async getTeacherDiary(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('subjectId') subjectId?: string,
    @Query('semester') semester?: number,
  ) {
    return this.diaryService.getTeacherDiaryEntries(user.id, { subjectId, semester });
  }

  /**
   * 3. Teacher updates an existing diary entry
   */
  @Can(TeacherPolicy, 'teachClass')
  @Patch(['teacher/diary/:id', 'diary/:id'])
  async updateDiaryEntry(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateDiaryEntryDto,
  ) {
    return this.diaryService.updateDiaryEntry(user.id, id, dto);
  }

  @Can(TeacherPolicy, 'teachClass')
  @Put(['teacher/diary/:id', 'diary/:id'])
  async updateDiaryEntryPut(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateDiaryEntryDto,
  ) {
    return this.diaryService.updateDiaryEntry(user.id, id, dto);
  }

  /**
   * 4. Teacher deletes a diary entry
   */
  @Can(TeacherPolicy, 'teachClass')
  @Delete('teacher/diary/:id')
  async deleteDiaryEntry(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.diaryService.deleteDiaryEntry(user.id, id);
  }

  /**
   * 4. Student views their class diary & lecture notes
   * Scoped to student's department, shift, semester
   */
  @Can(StudentPolicy, 'readProfile')
  @Get('student/diary')
  async getStudentDiary(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('semester') semester?: number,
  ) {
    return this.diaryService.getStudentDiaryEntries(user.id, semester);
  }

  /**
   * 5. Smart Upcoming Exam & Class Test Reminders
   * Returns countdown, urgent status (2 days or less), and syllabus for teacher & student
   */
  @Can.Anyone()
  @Get('reminders')
  async getReminders(@CurrentUser() user: AuthenticatedUserContext) {
    return this.diaryService.getUpcomingReminders(user.id, user.role);
  }
}

