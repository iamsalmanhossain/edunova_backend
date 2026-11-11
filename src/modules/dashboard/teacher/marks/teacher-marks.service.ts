import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ExamType, ResultPublicationStatus, Shift } from '@prisma/client';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { SubmitResultDto } from './dto/submit-result.dto.js';
import { BulkSubmitResultsDto } from './dto/bulk-submit-results.dto.js';
import { ImportExcelResultDto } from './dto/import-excel-result.dto.js';
import { QueryTeacherResultsDto } from './dto/query-results.dto.js';
import { CreateExamDto } from './dto/create-exam.dto.js';
import { EnterMarksDto } from './dto/enter-marks.dto.js';
import { UpdateMarkDto } from './dto/update-mark.dto.js';
import { QueryExamsDto } from './dto/query-exams.dto.js';
import { PublishResultDto } from './dto/publish-result.dto.js';
import { ConfirmImportDto } from './dto/confirm-import.dto.js';
import { calculateGrade } from './utils/grading.util.js';
import {
  generateClassResultExcel,
  generateTemplate,
} from './utils/excel-generator.util.js';
import {
  generateClassResultPdf,
  generateStudentResultPdf,
} from './utils/pdf-generator.util.js';
import {
  generateMasterOverviewPdf,
  type SubjectMasterOverviewData,
} from './utils/master-overview-pdf-generator.util.js';
import { NotificationService } from '../../notification/notification.service.js';

@Injectable()
export class TeacherMarksService {
  private readonly logger = new Logger(TeacherMarksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Derive authoritative teacher profile from server-side session/token
   */
  private async getAuthorizedTeacher(teacherUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: teacherUserId },
      include: {
        teacherProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user || user.role !== 'TEACHER' || user.deletedAt) {
      throw new NotFoundException('Teacher account not found or has been deactivated');
    }

    if (!user.teacherProfile || user.teacherProfile.deletedAt) {
      throw new NotFoundException('Teacher profile not found');
    }

    if (user.teacherProfile.approvalStatus !== 'APPROVED') {
      throw new ForbiddenException(
        'Teacher account is pending administrator approval. Marks access is restricted.',
      );
    }

    if (!user.teacherProfile.departmentId || !user.teacherProfile.shift || !user.teacherProfile.department) {
      throw new BadRequestException(
        'Teacher profile has not been assigned to a department or shift',
      );
    }

    return {
      ...user,
      teacherProfile: {
        ...user.teacherProfile,
        departmentId: user.teacherProfile.departmentId,
        shift: user.teacherProfile.shift,
        department: user.teacherProfile.department,
      },
    };
  }

  /**
   * 1. Submit Exam Results (Direct result entry - no separate exam creation needed)
   * Automatically creates or updates the exam assessment with the input examName,
   * calculates grades, and saves/publishes student marks in one operation.
   */
  async submitResult(teacherUserId: string, dto: SubmitResultDto) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    // 1. Validate subject belongs to teacher's department
    const subject = await this.prisma.subject.findFirst({
      where: {
        id: dto.subjectId,
        departmentId: teacherProfile.departmentId,
        deletedAt: null,
      },
    });

    if (!subject) {
      throw new BadRequestException(
        `Subject not found or does not belong to your department (${teacherProfile.department.name})`,
      );
    }

    const effectiveSemester = dto.semester || subject.semester;

    if (dto.passMarks != null && dto.passMarks > dto.totalMarks) {
      throw new BadRequestException('Pass marks cannot exceed total marks');
    }

    const shift = dto.shift || teacherProfile.shift;

    if (!dto.marks || dto.marks.length === 0) {
      throw new BadRequestException('At least one student mark must be provided');
    }

    // 2. Validate marks entries and auto-resolve rollNo -> studentId
    const missingIdItems = dto.marks.filter((m) => !m.studentId);
    for (const item of missingIdItems) {
      if (!item.rollNo) {
        throw new BadRequestException('Each student mark entry must have either studentId or rollNo');
      }
    }

    if (missingIdItems.length > 0) {
      const distinctRolls = Array.from(new Set(missingIdItems.map((m) => String(m.rollNo).trim())));
      const matchedStudents = await this.prisma.studentProfile.findMany({
        where: {
          rollNo: { in: distinctRolls },
          instituteId: teacherProfile.instituteId,
          departmentId: teacherProfile.departmentId,
          semester: effectiveSemester,
          shift,
          deletedAt: null,
        },
        select: { id: true, rollNo: true },
      });

      const rollToIdMap = new Map(matchedStudents.map((s) => [s.rollNo, s.id]));

      for (const item of missingIdItems) {
        const studentId = rollToIdMap.get(String(item.rollNo).trim());
        if (!studentId) {
          throw new BadRequestException(
            `Student with roll number "${item.rollNo}" not found in your department and semester`,
          );
        }
        item.studentId = studentId;
      }
    }

    const studentIdSet = new Set<string>();
    for (const item of dto.marks) {
      const studentId = item.studentId!;
      if (studentIdSet.has(studentId)) {
        throw new BadRequestException(
          `Duplicate student ID ${studentId} (roll: ${item.rollNo || 'N/A'}) found in submitted marks list`,
        );
      }
      studentIdSet.add(studentId);

      if (item.obtainedMarks < 0) {
        throw new BadRequestException(
          `Obtained marks cannot be negative for student ${item.rollNo || studentId}`,
        );
      }
      if (item.obtainedMarks > dto.totalMarks) {
        throw new BadRequestException(
          `Obtained marks (${item.obtainedMarks}) cannot exceed total marks (${dto.totalMarks}) for student ${item.rollNo || studentId}`,
        );
      }
    }

    // 3. Verify students belong to authorized class scope (Department, Semester, Shift)
    const validStudents = await this.prisma.studentProfile.findMany({
      where: {
        id: { in: Array.from(studentIdSet) },
        instituteId: teacherProfile.instituteId,
        departmentId: teacherProfile.departmentId,
        semester: effectiveSemester,
        shift,
        deletedAt: null,
      },
      select: {
        id: true,
        rollNo: true,
        session: true,
        user: { select: { name: true } },
      },
    });

    const validStudentMap = new Map(validStudents.map((s) => [s.id, s]));
    for (const item of dto.marks) {
      if (!validStudentMap.has(item.studentId!)) {
        // Find student name / roll to avoid showing raw UUID
        const fallbackStudent = await this.prisma.studentProfile.findUnique({
          where: { id: item.studentId! },
          select: { rollNo: true, user: { select: { name: true } } },
        });
        const studentLabel = fallbackStudent
          ? `"${fallbackStudent.user?.name || 'Student'}" (Roll: ${fallbackStudent.rollNo || 'N/A'})`
          : (item.rollNo ? `Roll: ${item.rollNo}` : 'Student');
        throw new BadRequestException(
          `Student ${studentLabel} is not enrolled in this department, semester, and shift`,
        );
      }
    }

    // Auto-detect session from students if teacher did not provide one
    const detectedSession = validStudents.find((s) => s.session)?.session;
    const effectiveSession = dto.session && dto.session.trim()
      ? dto.session.trim()
      : (detectedSession || `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`);

    const publicationStatus = dto.publish
      ? ResultPublicationStatus.PUBLISHED
      : ResultPublicationStatus.DRAFT;
    const publishedAt = dto.publish ? new Date() : null;

    // 4. Verify no duplicate exam name exists for this department, subject, semester, shift, session
    const existingExam = await this.prisma.exam.findFirst({
      where: {
        departmentId: teacherProfile.departmentId,
        subjectId: dto.subjectId,
        semester: effectiveSemester,
        shift,
        session: effectiveSession,
        name: { equals: dto.examName.trim(), mode: 'insensitive' },
        deletedAt: null,
      },
    });

    if (existingExam) {
      throw new ConflictException(
        `এই বিষয়ে '${effectiveSession}' সেশনের '${dto.examName.trim()}' নামে একটি পরীক্ষা ইতিমধ্যে তৈরি করা রয়েছে। একই নামে একাধিক পরীক্ষা তৈরি করা যাবে না। অনুগ্রহ করে ভিন্ন নাম দিন (যেমন: CT-1, CT-2, Midterm ইত্যাদি)।`,
      );
    }

    let exam;
    try {
      exam = await this.prisma.exam.create({
        data: {
          instituteId: teacherProfile.instituteId,
          departmentId: teacherProfile.departmentId,
          teacherId: teacherProfile.id,
          subjectId: dto.subjectId,
          semester: effectiveSemester,
          shift,
          session: effectiveSession,
          name: dto.examName.trim(),
          examType: dto.examType ?? ExamType.MID_TERM,
          totalMarks: dto.totalMarks,
          passMarks: dto.passMarks ?? null,
          status: publicationStatus,
          publishedAt,
          remarks: dto.remarks?.trim() || null,
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        throw new ConflictException(
          `এই বিষয়ে '${effectiveSession}' সেশনের '${dto.examName.trim()}' নামে একটি পরীক্ষা ইতিমধ্যে বিদ্যমান রয়েছে। অনুগ্রহ করে ভিন্ন নাম দিন।`,
        );
      }
      throw err;
    }

    // 5. Upsert Student Marks within a transaction
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.marks) {
        const gradeCalc = calculateGrade(
          item.obtainedMarks,
          dto.totalMarks,
          dto.passMarks,
        );

        await tx.studentMark.upsert({
          where: {
            examId_studentId: {
              examId: exam.id,
              studentId: item.studentId!,
            },
          },
          create: {
            examId: exam.id,
            studentId: item.studentId!,
            obtainedMarks: item.obtainedMarks,
            totalMarks: dto.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: item.remarks?.trim() || null,
            status: publicationStatus,
          },
          update: {
            obtainedMarks: item.obtainedMarks,
            totalMarks: dto.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: item.remarks?.trim() || null,
            status: publicationStatus,
            deletedAt: null,
          },
        });
      }
    });

    await this.auditService.logEvent({
      action: dto.publish ? 'RESULT_SUBMITTED_AND_PUBLISHED' : 'RESULT_SUBMITTED_DRAFT',
      entityType: 'Exam',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: {
        examName: exam.name,
        subjectId: exam.subjectId,
        marksCount: dto.marks.length,
        status: publicationStatus,
      },
    });

    // Dispatch targeted notification to students of this class if published
    if (dto.publish) {
      try {
        await this.notificationService.sendTargetedNotification({
          instituteId: teacherProfile.instituteId,
          departmentId: teacherProfile.departmentId,
          semester: effectiveSemester,
          shift: exam.shift,
          type: 'RESULT_PUBLISHED',
          title: `🎯 Result Published: ${exam.name}`,
          message: `Marks for "${subject.name} (${subject.code})" have been published by ${teacherUser.name}. Tap to view your score and letter grade.`,
          route: '/dashboard/student/results',
          senderUserId: teacherUser.id,
          senderName: teacherUser.name,
          senderRole: 'TEACHER',
          metadata: {
            examId: exam.id,
            examName: exam.name,
            examType: exam.examType,
            subjectId: subject.id,
            subjectName: subject.name,
            subjectCode: subject.code,
            semester: exam.semester,
            shift: exam.shift,
          },
        });
      } catch {
        // Non-blocking notification
      }
    }

    return {
      message: dto.publish
        ? `Result for "${exam.name}" submitted and published successfully. Students can now view their marks.`
        : `Result for "${exam.name}" saved as draft. You can publish it when ready.`,
      resultId: exam.id,
      examName: exam.name,
      examType: exam.examType,
      subject: {
        id: subject.id,
        name: subject.name,
        code: subject.code,
      },
      semester: exam.semester,
      shift: exam.shift,
      session: exam.session,
      totalMarks: exam.totalMarks,
      passMarks: exam.passMarks,
      status: publicationStatus,
      publishedAt: exam.publishedAt,
      marksSubmittedCount: dto.marks.length,
    };
  }

  /**
   * 1a. JSON Copy & Paste Result Import:
   * Accepts raw JSON text string (from textarea) or parsed JSON object.
   * Resolves student roll numbers or UUIDs, calculates grades, and saves/publishes result.
   */
  async pasteJsonResult(teacherUserId: string, payload: any) {
    if (!payload) {
      throw new BadRequestException('Please provide JSON payload');
    }

    let data = payload;
    if (typeof payload === 'string') {
      try {
        data = JSON.parse(payload);
      } catch (err: any) {
        throw new BadRequestException(`Invalid JSON text: ${err.message}`);
      }
    } else if (payload.rawJson && typeof payload.rawJson === 'string') {
      try {
        data = JSON.parse(payload.rawJson);
      } catch (err: any) {
        throw new BadRequestException(`Invalid rawJson string: ${err.message}`);
      }
    } else if (payload.jsonText && typeof payload.jsonText === 'string') {
      try {
        data = JSON.parse(payload.jsonText);
      } catch (err: any) {
        throw new BadRequestException(`Invalid jsonText string: ${err.message}`);
      }
    }

    if (!data || typeof data !== 'object') {
      throw new BadRequestException('Pasted JSON must be a valid JSON object');
    }

    if (!data.subjectId) {
      throw new BadRequestException('Pasted JSON is missing required field: "subjectId"');
    }
    if (!data.examName) {
      throw new BadRequestException('Pasted JSON is missing required field: "examName"');
    }
    if (data.totalMarks == null || isNaN(Number(data.totalMarks))) {
      throw new BadRequestException('Pasted JSON is missing required field: "totalMarks"');
    }
    if (!Array.isArray(data.marks) || data.marks.length === 0) {
      throw new BadRequestException('Pasted JSON must contain a non-empty "marks" array');
    }

    return this.submitResult(teacherUserId, data as SubmitResultDto);
  }

  /**
   * Bulk Submit Multiple Exam Results (JSON)
   * Process multiple exam results in a single API call.
   */
  async bulkSubmitResults(teacherUserId: string, dto: BulkSubmitResultsDto) {
    if (!dto.results || dto.results.length === 0) {
      throw new BadRequestException('At least one exam result must be provided in bulk');
    }

    const processed = [];
    for (const item of dto.results) {
      const res = await this.submitResult(teacherUserId, item);
      processed.push(res);
    }

    return {
      message: `Successfully processed ${processed.length} exam results in bulk`,
      totalSubmitted: processed.length,
      successful: processed.length,
      failed: 0,
      data: processed,
    };
  }

  /**
   * Bulk Import Results from Excel / CSV File
   * Accepts uploaded spreadsheet, resolves Roll No / Student ID, and saves all marks in one go.
   */
  async importResultsFromExcel(
    teacherUserId: string,
    fileBuffer: Buffer,
    meta: ImportExcelResultDto,
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Invalid file format. Please upload a valid .xlsx or .csv file');
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException('Spreadsheet contains no sheets');
    }

    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet);

    if (!rawRows || rawRows.length === 0) {
      throw new BadRequestException('Spreadsheet contains no data rows');
    }

    // Load department students to resolve rollNo -> studentId
    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: teacherProfile.instituteId,
        departmentId: teacherProfile.departmentId,
        deletedAt: null,
      },
      select: { id: true, userId: true, rollNo: true },
    });

    const studentByRoll = new Map<string, string>();
    const studentById = new Set<string>();

    for (const s of students) {
      studentById.add(s.id);
      if (s.userId) studentById.add(s.userId);
      if (s.rollNo) studentByRoll.set(s.rollNo.trim().toLowerCase(), s.id);
    }

    const marks: { studentId: string; obtainedMarks: number; remarks?: string }[] = [];

    for (const row of rawRows) {
      const roll = (row['Roll No'] ?? row['Roll'] ?? row['rollNo'] ?? row['roll'] ?? '')
        .toString()
        .trim();
      const rawId = (
        row['Student ID'] ??
        row['Student Id'] ??
        row['studentId'] ??
        row['ID'] ??
        row['id'] ??
        ''
      )
        .toString()
        .trim();

      const rawMarks =
        row['Obtained Marks'] ??
        row['Obtained'] ??
        row['Marks'] ??
        row['obtainedMarks'] ??
        row['marks'];

      if (rawMarks == null || rawMarks === '') continue;

      const obtainedMarks = Number(rawMarks);
      if (isNaN(obtainedMarks) || obtainedMarks < 0) {
        throw new BadRequestException(`Invalid obtained marks "${rawMarks}" in spreadsheet`);
      }

      let resolvedStudentId: string | undefined;

      if (rawId && studentById.has(rawId)) {
        resolvedStudentId = rawId;
      } else if (roll && studentByRoll.has(roll.toLowerCase())) {
        resolvedStudentId = studentByRoll.get(roll.toLowerCase());
      }

      if (!resolvedStudentId) {
        throw new BadRequestException(
          `Could not match student with Roll "${roll || rawId}" in your department (${teacherProfile.department.name})`,
        );
      }

      const remarks = (row['Remarks'] ?? row['remarks'] ?? '').toString().trim() || undefined;

      marks.push({
        studentId: resolvedStudentId,
        obtainedMarks,
        remarks,
      });
    }

    if (marks.length === 0) {
      throw new BadRequestException('No valid student marks could be extracted from spreadsheet');
    }

    return this.submitResult(teacherUserId, {
      ...meta,
      marks,
    });
  }

  /**
   * 2. View/List Results Given by Teacher
   */
  async getResults(teacherUserId: string, query: QueryTeacherResultsDto) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const semesterNum = query.semester != null ? Number(query.semester) : undefined;
    const sessionStr = query.session ? query.session.trim() : undefined;
    const shiftVal = query.shift || teacherProfile.shift;

    const where: Prisma.ExamWhereInput = {
      instituteId: teacherProfile.instituteId,
      departmentId: teacherProfile.departmentId,
      shift: shiftVal,
      deletedAt: null,
      ...(semesterNum && { semester: semesterNum }),
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(sessionStr && { session: sessionStr }),
      ...(query.status && { status: query.status }),
      ...(query.examType && { examType: query.examType }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search.trim(), mode: 'insensitive' } },
          { subject: { name: { contains: query.search.trim(), mode: 'insensitive' } } },
          { subject: { code: { contains: query.search.trim(), mode: 'insensitive' } } },
        ],
      }),
    };

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const [total, exams] = await Promise.all([
      this.prisma.exam.count({ where }),
      this.prisma.exam.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          marks: {
            where: { deletedAt: null },
            select: { obtainedMarks: true, grade: true, gradePoint: true },
          },
          _count: {
            select: { marks: true },
          },
        },
      }),
    ]);

    return {
      message: 'Results retrieved successfully',
      data: exams.map((e) => {
        const marksCount = e.marks.length;
        const totalScore = e.marks.reduce((sum, m) => sum + m.obtainedMarks, 0);
        const avgScore = marksCount > 0 ? Math.round((totalScore / marksCount) * 100) / 100 : null;
        const passCount = e.marks.filter((m) => m.grade !== 'F').length;
        const failCount = marksCount - passCount;

        return {
          id: e.id,
          examName: e.name,
          examType: e.examType,
          subject: e.subject,
          semester: e.semester,
          shift: e.shift,
          session: e.session,
          totalMarks: e.totalMarks,
          passMarks: e.passMarks,
          status: e.status,
          publishedAt: e.publishedAt,
          remarks: e.remarks,
          marksEnteredCount: marksCount,
          stats: {
            averageScore: avgScore,
            passedStudents: passCount,
            failedStudents: failCount,
          },
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        };
      }),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 3. Get Result Details (Full Result Sheet)
   */
  async getResultDetails(teacherUserId: string, resultId: string) {
    return this.getExamDetailsWithStudents(teacherUserId, resultId);
  }

  /**
   * 4. Delete Result
   */
  async deleteResult(teacherUserId: string, resultId: string) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: resultId },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Result not found');
    }

    if (
      exam.instituteId !== teacherProfile.instituteId ||
      exam.departmentId !== teacherProfile.departmentId ||
      exam.shift !== teacherProfile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to delete this result',
      );
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.exam.update({
        where: { id: exam.id },
        data: { deletedAt: now },
      }),
      this.prisma.studentMark.updateMany({
        where: { examId: exam.id, deletedAt: null },
        data: { deletedAt: now },
      }),
    ]);

    await this.auditService.logEvent({
      action: 'RESULT_DELETED',
      entityType: 'Exam',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: { examName: exam.name },
    });

    return { message: 'Result deleted successfully' };
  }

  /**
   * Create an Exam / Assessment (Legacy endpoint preserved)
   */
  async createExam(teacherUserId: string, dto: CreateExamDto) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    // Validate subject belongs to teacher's department and semester
    const subject = await this.prisma.subject.findFirst({
      where: {
        id: dto.subjectId,
        departmentId: teacherProfile.departmentId,
        semester: dto.semester,
        deletedAt: null,
      },
    });

    if (!subject) {
      throw new BadRequestException(
        `Subject not found or does not belong to your department (${teacherProfile.department.name}) and Semester ${dto.semester}`,
      );
    }

    if (dto.passMarks != null && dto.passMarks > dto.totalMarks) {
      throw new BadRequestException('Pass marks cannot exceed total marks');
    }

    const effectiveSession = dto.session && dto.session.trim()
      ? dto.session.trim()
      : `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`;

    // Check duplicate exam
    const existing = await this.prisma.exam.findFirst({
      where: {
        departmentId: teacherProfile.departmentId,
        subjectId: dto.subjectId,
        semester: dto.semester,
        shift: teacherProfile.shift,
        session: effectiveSession,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
        deletedAt: null,
      },
    });

    if (existing) {
      throw new ConflictException(
        `এই বিষয়ে '${effectiveSession}' সেশনের '${dto.name.trim()}' নামে একটি পরীক্ষা ইতিমধ্যে তৈরি করা রয়েছে। একই নামে একাধিক পরীক্ষা তৈরি করা যাবে না। অনুগ্রহ করে ভিন্ন নাম দিন (যেমন: CT-1, CT-2, Midterm ইত্যাদি)।`,
      );
    }

    const exam = await this.prisma.exam.create({
      data: {
        instituteId: teacherProfile.instituteId,
        departmentId: teacherProfile.departmentId,
        teacherId: teacherProfile.id,
        subjectId: dto.subjectId,
        semester: dto.semester,
        shift: teacherProfile.shift,
        session: effectiveSession,
        name: dto.name.trim(),
        examType: dto.examType,
        totalMarks: dto.totalMarks,
        passMarks: dto.passMarks ?? null,
        examDate: dto.examDate ? new Date(dto.examDate) : null,
        remarks: dto.remarks?.trim() || null,
        status: ResultPublicationStatus.DRAFT,
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
      },
    });

    await this.auditService.logEvent({
      action: 'EXAM_CREATED',
      entityType: 'Exam',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: {
        examName: exam.name,
        subjectId: exam.subjectId,
        totalMarks: exam.totalMarks,
      },
    });

    return {
      message: 'Exam created successfully',
      exam,
    };
  }

  /**
   * 2. List Exams for Teacher's Department & Shift
   */
  async getExams(teacherUserId: string, query: QueryExamsDto) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const semesterNum = query.semester != null ? Number(query.semester) : undefined;
    const sessionStr = query.session ? query.session.trim() : undefined;

    const where: Prisma.ExamWhereInput = {
      instituteId: teacherProfile.instituteId,
      departmentId: teacherProfile.departmentId,
      shift: teacherProfile.shift,
      deletedAt: null,
      ...(semesterNum && { semester: semesterNum }),
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(sessionStr && { session: sessionStr }),
      ...(query.status && { status: query.status }),
    };

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const [total, exams] = await Promise.all([
      this.prisma.exam.count({ where }),
      this.prisma.exam.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          teacher: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          _count: {
            select: { marks: true },
          },
        },
      }),
    ]);

    return {
      data: exams.map((e) => ({
        id: e.id,
        name: e.name,
        examType: e.examType,
        semester: e.semester,
        shift: e.shift,
        session: e.session,
        totalMarks: e.totalMarks,
        passMarks: e.passMarks,
        examDate: e.examDate,
        status: e.status,
        publishedAt: e.publishedAt,
        remarks: e.remarks,
        subject: e.subject,
        teacher: {
          id: e.teacher.id,
          name: e.teacher.user.name,
        },
        enteredMarksCount: e._count.marks,
        createdAt: e.createdAt,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 3. Get Exam Details with Students (Preloaded for Marks Entry)
   */
  async getExamDetailsWithStudents(teacherUserId: string, examId: string) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
        institute: { select: { id: true, name: true, code: true } },
        teacher: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    if (
      exam.instituteId !== teacherProfile.instituteId ||
      exam.departmentId !== teacherProfile.departmentId ||
      exam.shift !== teacherProfile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to view or manage marks for this exam',
      );
    }

    // Fetch all eligible students for this class
    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        deletedAt: null,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: [{ rollNo: 'asc' }, { createdAt: 'asc' }],
    });

    // Fetch existing marks
    const existingMarks = await this.prisma.studentMark.findMany({
      where: {
        examId: exam.id,
        deletedAt: null,
      },
      include: {
        student: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    const marksMap = new Map<string, (typeof existingMarks)[0]>();
    existingMarks.forEach((m) => marksMap.set(m.studentId, m));

    // Combine roster students and any additional students with entered marks
    const seenStudentIds = new Set<string>();
    const combinedStudentList: Array<{
      id: string;
      userId: string;
      name: string;
      rollNo?: string | null;
      registrationNo?: string | null;
      semester?: number | null;
      shift: any;
      session?: string | null;
    }> = [];

    students.forEach((s) => {
      seenStudentIds.add(s.id);
      combinedStudentList.push({
        id: s.id,
        userId: s.userId,
        name: s.user.name,
        rollNo: s.rollNo,
        registrationNo: s.registrationNo,
        semester: s.semester,
        shift: s.shift,
        session: s.session,
      });
    });

    existingMarks.forEach((m) => {
      if (!seenStudentIds.has(m.studentId) && m.student) {
        seenStudentIds.add(m.studentId);
        combinedStudentList.push({
          id: m.student.id,
          userId: m.student.userId,
          name: m.student.user.name,
          rollNo: m.student.rollNo,
          registrationNo: m.student.registrationNo,
          semester: m.student.semester,
          shift: m.student.shift,
          session: m.student.session,
        });
      }
    });

    const studentMarksList = combinedStudentList.map((s) => {
      const mark = marksMap.get(s.id);
      return {
        studentId: s.id,
        userId: s.userId,
        name: s.name,
        rollNo: s.rollNo,
        registrationNo: s.registrationNo,
        semester: s.semester,
        shift: s.shift,
        session: s.session,
        marksEntry: mark
          ? {
              id: mark.id,
              obtainedMarks: mark.obtainedMarks,
              totalMarks: mark.totalMarks,
              percentage: mark.percentage,
              grade: mark.grade,
              gradePoint: mark.gradePoint,
              remarks: mark.remarks,
              status: mark.status,
              updatedAt: mark.updatedAt,
            }
          : null,
      };
    });

    return {
      exam: {
        id: exam.id,
        name: exam.name,
        examType: exam.examType,
        totalMarks: exam.totalMarks,
        passMarks: exam.passMarks,
        semester: exam.semester,
        shift: exam.shift,
        session: exam.session,
        status: exam.status,
        publishedAt: exam.publishedAt,
        subject: exam.subject,
        department: exam.department,
        institute: exam.institute,
      },
      stats: {
        totalEligibleStudents: students.length,
        marksEnteredCount: existingMarks.length,
        pendingMarksCount: Math.max(0, students.length - existingMarks.length),
      },
      students: studentMarksList,
    };
  }

  /**
   * 4. Save/Enter Marks (Single or Batch)
   */
  async enterMarks(teacherUserId: string, examId: string, dto: EnterMarksDto) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        subject: { select: { id: true, name: true, code: true } },
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    if (
      exam.instituteId !== teacherProfile.instituteId ||
      exam.departmentId !== teacherProfile.departmentId ||
      exam.shift !== teacherProfile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to manage marks for this exam',
      );
    }

    if (!dto.marks || dto.marks.length === 0) {
      throw new BadRequestException('At least one student mark must be provided');
    }

    // Check for duplicate studentIds in payload
    const studentIdSet = new Set<string>();
    for (const item of dto.marks) {
      if (studentIdSet.has(item.studentId)) {
        throw new BadRequestException(
          `Duplicate student ID ${item.studentId} found in submitted marks list`,
        );
      }
      studentIdSet.add(item.studentId);
    }

    // Verify all students exist in the authorized scope
    const validStudents = await this.prisma.studentProfile.findMany({
      where: {
        id: { in: Array.from(studentIdSet) },
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        deletedAt: null,
      },
      select: { id: true, rollNo: true },
    });

    const validStudentIdSet = new Set(validStudents.map((s) => s.id));
    for (const item of dto.marks) {
      if (!validStudentIdSet.has(item.studentId)) {
        throw new BadRequestException(
          `Student ${item.studentId} is not enrolled in this department, semester, and shift`,
        );
      }

      if (item.obtainedMarks < 0) {
        throw new BadRequestException(
          `Obtained marks cannot be negative for student ${item.studentId}`,
        );
      }

      if (item.obtainedMarks > exam.totalMarks) {
        throw new BadRequestException(
          `Obtained marks (${item.obtainedMarks}) cannot exceed exam total marks (${exam.totalMarks})`,
        );
      }
    }

    // Save marks within a transaction
    const publicationStatus = dto.publishImmediately
      ? ResultPublicationStatus.PUBLISHED
      : exam.status;

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.marks) {
        const gradeCalc = calculateGrade(
          item.obtainedMarks,
          exam.totalMarks,
          exam.passMarks,
        );

        await tx.studentMark.upsert({
          where: {
            examId_studentId: {
              examId: exam.id,
              studentId: item.studentId,
            },
          },
          create: {
            examId: exam.id,
            studentId: item.studentId,
            obtainedMarks: item.obtainedMarks,
            totalMarks: exam.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: item.remarks?.trim() || null,
            status: publicationStatus,
          },
          update: {
            obtainedMarks: item.obtainedMarks,
            totalMarks: exam.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: item.remarks?.trim() || null,
            status: publicationStatus,
            deletedAt: null,
          },
        });
      }

      if (dto.publishImmediately && exam.status !== ResultPublicationStatus.PUBLISHED) {
        await tx.exam.update({
          where: { id: exam.id },
          data: {
            status: ResultPublicationStatus.PUBLISHED,
            publishedAt: new Date(),
          },
        });
      }
    });

    await this.auditService.logEvent({
      action: 'MARKS_SAVED',
      entityType: 'StudentMark',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: {
        examId: exam.id,
        count: dto.marks.length,
        publishImmediately: dto.publishImmediately,
      },
    });

    return {
      message: `Successfully saved marks for ${dto.marks.length} students`,
      examId: exam.id,
      savedCount: dto.marks.length,
      status: publicationStatus,
    };
  }

  /**
   * 5. Update a Single Student Mark
   */
  async updateSingleMark(
    teacherUserId: string,
    examId: string,
    studentId: string,
    dto: UpdateMarkDto,
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    if (
      exam.instituteId !== teacherProfile.instituteId ||
      exam.departmentId !== teacherProfile.departmentId ||
      exam.shift !== teacherProfile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to edit marks for this exam',
      );
    }

    if (dto.obtainedMarks > exam.totalMarks) {
      throw new BadRequestException(
        `Obtained marks (${dto.obtainedMarks}) cannot exceed total marks (${exam.totalMarks})`,
      );
    }

    const mark = await this.prisma.studentMark.findUnique({
      where: {
        examId_studentId: {
          examId,
          studentId,
        },
      },
    });

    if (!mark || mark.deletedAt) {
      throw new NotFoundException('Marks record for this student does not exist');
    }

    const gradeCalc = calculateGrade(
      dto.obtainedMarks,
      exam.totalMarks,
      exam.passMarks,
    );

    const updated = await this.prisma.studentMark.update({
      where: { id: mark.id },
      data: {
        obtainedMarks: dto.obtainedMarks,
        percentage: gradeCalc.percentage,
        grade: gradeCalc.grade,
        gradePoint: gradeCalc.gradePoint,
        remarks: dto.remarks !== undefined ? dto.remarks?.trim() || null : mark.remarks,
      },
    });

    await this.auditService.logEvent({
      action: 'MARK_UPDATED',
      entityType: 'StudentMark',
      entityId: updated.id,
      actorId: teacherUserId,
      metadata: {
        examId,
        studentId,
        oldMarks: mark.obtainedMarks,
        newMarks: updated.obtainedMarks,
      },
    });

    return {
      message: 'Student mark updated successfully',
      mark: updated,
    };
  }

  /**
   * 6. Publish or Unpublish Result
   */
  async updatePublicationStatus(
    teacherUserId: string,
    examId: string,
    dto: PublishResultDto,
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    if (
      exam.instituteId !== teacherProfile.instituteId ||
      exam.departmentId !== teacherProfile.departmentId ||
      exam.shift !== teacherProfile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to publish results for this exam',
      );
    }

    const publishedAt =
      dto.status === ResultPublicationStatus.PUBLISHED ? new Date() : null;

    await this.prisma.$transaction([
      this.prisma.exam.update({
        where: { id: exam.id },
        data: {
          status: dto.status,
          publishedAt,
        },
      }),
      this.prisma.studentMark.updateMany({
        where: { examId: exam.id, deletedAt: null },
        data: { status: dto.status },
      }),
    ]);

    await this.auditService.logEvent({
      action: dto.status === ResultPublicationStatus.PUBLISHED ? 'RESULT_PUBLISHED' : 'RESULT_UNPUBLISHED',
      entityType: 'Exam',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: {
        examId: exam.id,
        newStatus: dto.status,
      },
    });

    if (dto.status === ResultPublicationStatus.PUBLISHED) {
      try {
        const subject = await this.prisma.subject.findUnique({
          where: { id: exam.subjectId },
          select: { id: true, name: true, code: true },
        });

        await this.notificationService.sendTargetedNotification({
          instituteId: exam.instituteId,
          departmentId: exam.departmentId,
          semester: exam.semester,
          shift: exam.shift,
          type: 'RESULT_PUBLISHED',
          title: `🎯 Result Published: ${exam.name}`,
          message: `Marks for "${subject?.name || 'Course'} (${subject?.code || ''})" have been officially released by ${teacherUser.name}. Click to view your report card.`,
          route: '/dashboard/student/results',
          senderUserId: teacherUser.id,
          senderName: teacherUser.name,
          senderRole: 'TEACHER',
          metadata: {
            examId: exam.id,
            examName: exam.name,
            examType: exam.examType,
            subjectId: exam.subjectId,
            subjectName: subject?.name,
            subjectCode: subject?.code,
            semester: exam.semester,
            shift: exam.shift,
          },
        });
      } catch {
        // Non-blocking notification
      }
    }

    return {
      message: `Result successfully marked as ${dto.status}`,
      status: dto.status,
      publishedAt,
    };
  }

  /**
   * 7. Download Import Template (Excel or CSV)
   */
  async getImportTemplate(
    teacherUserId: string,
    examId: string,
    format: 'xlsx' | 'csv' = 'xlsx',
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        subject: { select: { code: true } },
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        session: exam.session,
        deletedAt: null,
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: [{ rollNo: 'asc' }, { createdAt: 'asc' }],
    });

    const studentRows = students.map((s) => ({
      rollNo: s.rollNo || '',
      name: s.user.name,
      studentId: s.id,
    }));

    const buffer = await generateTemplate(studentRows, exam.totalMarks, format);
    const extension = format === 'csv' ? 'csv' : 'xlsx';
    const mimeType =
      format === 'csv'
        ? 'text/csv'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const fileName = `Marks_Template_${exam.subject.code}_Sem${exam.semester}_${exam.session}.${extension}`;

    return { buffer, fileName, mimeType };
  }

  /**
   * 8. Bulk Import Preview & Validation
   */
  async previewImport(
    teacherUserId: string,
    examId: string,
    fileBuffer: Buffer,
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    // Load authorized students for matching
    const eligibleStudents = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        session: exam.session,
        deletedAt: null,
      },
      include: {
        user: { select: { name: true } },
      },
    });

    const studentById = new Map<string, (typeof eligibleStudents)[0]>();
    const studentByRoll = new Map<string, (typeof eligibleStudents)[0]>();

    eligibleStudents.forEach((s) => {
      studentById.set(s.id, s);
      if (s.rollNo) {
        studentByRoll.set(s.rollNo.trim(), s);
      }
    });

    // Check existing marks in DB
    const existingMarks = await this.prisma.studentMark.findMany({
      where: { examId: exam.id, deletedAt: null },
      select: { studentId: true, obtainedMarks: true },
    });
    const existingMarksMap = new Map<string, number>();
    existingMarks.forEach((m) => existingMarksMap.set(m.studentId, m.obtainedMarks));

    // Parse spreadsheet
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Could not read uploaded file. Please upload a valid CSV or XLSX file.');
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException('The uploaded file does not contain any sheets');
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rawRows.length === 0) {
      throw new BadRequestException('The uploaded file is empty');
    }

    const validRows: any[] = [];
    const invalidRows: any[] = [];
    const duplicateRows: any[] = [];
    const seenStudentIds = new Set<string>();

    rawRows.forEach((row, index) => {
      const rowNumber = index + 2; // Accounting for 1-based index + header row

      // Find roll, studentId, marks regardless of key casing
      const keys = Object.keys(row);
      const rollKey = keys.find((k) => /roll/i.test(k));
      const idKey = keys.find((k) => /student\s*id/i.test(k));
      const marksKey = keys.find((k) => /obtained/i.test(k) || /^marks$/i.test(k));
      const remarksKey = keys.find((k) => /remark/i.test(k));

      const rawRoll = rollKey ? String(row[rollKey]).trim() : '';
      const rawId = idKey ? String(row[idKey]).trim() : '';
      const rawMarks = marksKey ? row[marksKey] : '';
      const remarks = remarksKey ? String(row[remarksKey]).trim() : '';

      // Match student by ID or by Roll No
      let matchedStudent: (typeof eligibleStudents)[0] | undefined;
      if (rawId && studentById.has(rawId)) {
        matchedStudent = studentById.get(rawId);
      } else if (rawRoll && studentByRoll.has(rawRoll)) {
        matchedStudent = studentByRoll.get(rawRoll);
      }

      if (!matchedStudent) {
        invalidRows.push({
          rowNumber,
          rollNo: rawRoll,
          studentId: rawId,
          error: `Student with Roll "${rawRoll}" or ID "${rawId}" not found in this class`,
        });
        return;
      }

      // Check duplicates in file
      if (seenStudentIds.has(matchedStudent.id)) {
        duplicateRows.push({
          rowNumber,
          studentId: matchedStudent.id,
          rollNo: matchedStudent.rollNo,
          studentName: matchedStudent.user.name,
          error: 'Duplicate student entry in the uploaded file',
        });
        return;
      }
      seenStudentIds.add(matchedStudent.id);

      // Validate marks
      const obtainedMarks = Number(rawMarks);
      if (rawMarks === '' || isNaN(obtainedMarks)) {
        invalidRows.push({
          rowNumber,
          studentId: matchedStudent.id,
          rollNo: matchedStudent.rollNo,
          studentName: matchedStudent.user.name,
          error: 'Obtained marks value is missing or not a valid number',
        });
        return;
      }

      if (obtainedMarks < 0) {
        invalidRows.push({
          rowNumber,
          studentId: matchedStudent.id,
          rollNo: matchedStudent.rollNo,
          studentName: matchedStudent.user.name,
          error: `Obtained marks (${obtainedMarks}) cannot be negative`,
        });
        return;
      }

      if (obtainedMarks > exam.totalMarks) {
        invalidRows.push({
          rowNumber,
          studentId: matchedStudent.id,
          rollNo: matchedStudent.rollNo,
          studentName: matchedStudent.user.name,
          error: `Obtained marks (${obtainedMarks}) cannot exceed exam total marks (${exam.totalMarks})`,
        });
        return;
      }

      const isExisting = existingMarksMap.has(matchedStudent.id);
      const gradeCalc = calculateGrade(obtainedMarks, exam.totalMarks, exam.passMarks);

      validRows.push({
        rowNumber,
        studentId: matchedStudent.id,
        rollNo: matchedStudent.rollNo,
        studentName: matchedStudent.user.name,
        obtainedMarks,
        totalMarks: exam.totalMarks,
        percentage: gradeCalc.percentage,
        grade: gradeCalc.grade,
        gradePoint: gradeCalc.gradePoint,
        remarks,
        isExisting,
        previousMarks: isExisting ? existingMarksMap.get(matchedStudent.id) : null,
      });
    });

    return {
      examId: exam.id,
      examName: exam.name,
      totalMarks: exam.totalMarks,
      summary: {
        totalRowsParsed: rawRows.length,
        validCount: validRows.length,
        invalidCount: invalidRows.length,
        duplicateCount: duplicateRows.length,
        existingCount: validRows.filter((r) => r.isExisting).length,
      },
      validRows,
      invalidRows,
      duplicateRows,
    };
  }

  /**
   * 9. Confirm Bulk Import and Save Records
   */
  async confirmImport(
    teacherUserId: string,
    examId: string,
    dto: ConfirmImportDto,
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    if (!dto.records || dto.records.length === 0) {
      throw new BadRequestException('No records provided for import');
    }

    const studentIds = dto.records.map((r) => r.studentId);
    const existingMarks = await this.prisma.studentMark.findMany({
      where: { examId: exam.id, studentId: { in: studentIds }, deletedAt: null },
      select: { studentId: true },
    });
    const existingStudentIdSet = new Set(existingMarks.map((m) => m.studentId));

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const rec of dto.records) {
        if (rec.obtainedMarks < 0 || rec.obtainedMarks > exam.totalMarks) {
          skippedCount++;
          continue;
        }

        const isExisting = existingStudentIdSet.has(rec.studentId);
        if (isExisting && !dto.updateExisting) {
          skippedCount++;
          continue;
        }

        const gradeCalc = calculateGrade(rec.obtainedMarks, exam.totalMarks, exam.passMarks);

        await tx.studentMark.upsert({
          where: {
            examId_studentId: {
              examId: exam.id,
              studentId: rec.studentId,
            },
          },
          create: {
            examId: exam.id,
            studentId: rec.studentId,
            obtainedMarks: rec.obtainedMarks,
            totalMarks: exam.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: rec.remarks?.trim() || null,
            status: exam.status,
          },
          update: {
            obtainedMarks: rec.obtainedMarks,
            totalMarks: exam.totalMarks,
            percentage: gradeCalc.percentage,
            grade: gradeCalc.grade,
            gradePoint: gradeCalc.gradePoint,
            remarks: rec.remarks?.trim() || null,
            status: exam.status,
            deletedAt: null,
          },
        });

        if (isExisting) {
          updatedCount++;
        } else {
          importedCount++;
        }
      }
    });

    await this.auditService.logEvent({
      action: 'BULK_MARKS_IMPORTED',
      entityType: 'StudentMark',
      entityId: exam.id,
      actorId: teacherUserId,
      metadata: {
        examId: exam.id,
        importedCount,
        updatedCount,
        skippedCount,
      },
    });

    return {
      message: `Successfully processed import: ${importedCount} created, ${updatedCount} updated, ${skippedCount} skipped`,
      summary: {
        importedCount,
        updatedCount,
        skippedCount,
        totalProcessed: importedCount + updatedCount,
      },
    };
  }

  /**
   * 10. Download Class Result PDF
   */
  async downloadClassResultPdf(
    teacherUserId: string,
    examId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        institute: true,
        department: true,
        subject: true,
        teacher: {
          include: { user: { select: { name: true } } },
        },
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        deletedAt: null,
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: [{ rollNo: 'asc' }, { createdAt: 'asc' }],
    });

    const marks = await this.prisma.studentMark.findMany({
      where: { examId: exam.id, deletedAt: null },
      include: {
        student: {
          include: { user: { select: { name: true } } },
        },
      },
    });
    const marksMap = new Map(marks.map((m) => [m.studentId, m]));

    const seenIds = new Set<string>();
    const combinedList: Array<{ id: string; rollNo?: string | null; name: string }> = [];

    students.forEach((s) => {
      seenIds.add(s.id);
      combinedList.push({ id: s.id, rollNo: s.rollNo, name: s.user.name });
    });

    marks.forEach((m) => {
      if (!seenIds.has(m.studentId) && m.student) {
        seenIds.add(m.studentId);
        combinedList.push({
          id: m.student.id,
          rollNo: m.student.rollNo,
          name: m.student.user.name,
        });
      }
    });

    const records = combinedList.map((s, index) => {
      const m = marksMap.get(s.id);
      return {
        sl: index + 1,
        rollNo: s.rollNo || '-',
        studentName: s.name,
        obtainedMarks: m ? m.obtainedMarks : null,
        percentage: m ? m.percentage : null,
        grade: m ? m.grade : null,
        gradePoint: m ? m.gradePoint : null,
        status: m ? m.status : 'NOT_ENTERED',
      };
    });

    const buffer = await generateClassResultPdf({
      instituteName: exam.institute.name,
      departmentName: exam.department.name,
      semester: exam.semester,
      shift: exam.shift,
      session: exam.session,
      examName: exam.name,
      examType: exam.examType,
      subjectName: exam.subject.name,
      subjectCode: exam.subject.code,
      totalMarks: exam.totalMarks,
      passMarks: exam.passMarks,
      status: exam.status,
      teacherName: exam.teacher?.user?.name || teacherUser.name || 'Faculty Instructor',
      records,
    });

    const cleanSubjectName = (exam.subject.name || exam.subject.code || 'Subject')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const cleanExamName = (exam.name || 'Exam')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const fileName = `${cleanSubjectName}_${cleanExamName}_Class_Result.pdf`;

    return { buffer, fileName };
  }

  /**
   * 11. Download Individual Student Result PDF
   */
  async downloadStudentResultPdf(
    teacherUserId: string,
    examId: string,
    studentId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        institute: true,
        department: true,
        subject: true,
        teacher: {
          include: { user: { select: { name: true } } },
        },
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { user: { select: { name: true } } },
    });

    if (!student || student.deletedAt) {
      throw new NotFoundException('Student profile not found');
    }

    const mark = await this.prisma.studentMark.findUnique({
      where: {
        examId_studentId: {
          examId: exam.id,
          studentId: student.id,
        },
      },
    });

    if (!mark || mark.deletedAt) {
      throw new NotFoundException('No marks entered for this student yet');
    }

    const buffer = await generateStudentResultPdf({
      instituteName: exam.institute.name,
      studentName: student.user.name,
      rollNo: student.rollNo || '-',
      registrationNo: student.registrationNo || undefined,
      departmentName: exam.department.name,
      semester: exam.semester,
      shift: exam.shift,
      session: exam.session,
      examName: exam.name,
      examType: exam.examType,
      subjectName: exam.subject.name,
      subjectCode: exam.subject.code,
      totalMarks: exam.totalMarks,
      obtainedMarks: mark.obtainedMarks,
      percentage: mark.percentage,
      grade: mark.grade || '-',
      gradePoint: mark.gradePoint ?? 0,
      remarks: mark.remarks || undefined,
      status: mark.status,
      publishedAt: exam.publishedAt,
      teacherName: exam.teacher?.user?.name || teacherUser.name || 'Faculty Instructor',
    });

    const cleanStudentName = (student.user.name || 'Student')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const cleanSubjectName = (exam.subject.name || exam.subject.code || 'Subject')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const cleanExamName = (exam.name || 'Exam')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const fileName = `${cleanSubjectName}_${cleanExamName}_${cleanStudentName}_Transcript.pdf`;

    return { buffer, fileName };
  }

  /**
   * 12. Download Class Result Excel Sheet (.xlsx)
   */
  async downloadClassResultExcel(
    teacherUserId: string,
    examId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        institute: true,
        department: true,
        subject: true,
      },
    });

    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }

    const isAuthorized =
      exam.teacherId === teacherProfile.id ||
      exam.instituteId === teacherProfile.instituteId;
    if (!isAuthorized) {
      throw new ForbiddenException('Not authorized for this exam');
    }

    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: exam.instituteId,
        departmentId: exam.departmentId,
        semester: exam.semester,
        shift: exam.shift,
        deletedAt: null,
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: [{ rollNo: 'asc' }, { createdAt: 'asc' }],
    });

    const marks = await this.prisma.studentMark.findMany({
      where: { examId: exam.id, deletedAt: null },
      include: {
        student: {
          include: { user: { select: { name: true } } },
        },
      },
    });
    const marksMap = new Map(marks.map((m) => [m.studentId, m]));

    const seenIds = new Set<string>();
    const combinedList: Array<{ id: string; rollNo?: string | null; name: string }> = [];

    students.forEach((s) => {
      seenIds.add(s.id);
      combinedList.push({ id: s.id, rollNo: s.rollNo, name: s.user.name });
    });

    marks.forEach((m) => {
      if (!seenIds.has(m.studentId) && m.student) {
        seenIds.add(m.studentId);
        combinedList.push({
          id: m.student.id,
          rollNo: m.student.rollNo,
          name: m.student.user.name,
        });
      }
    });

    const records = combinedList.map((s) => {
      const m = marksMap.get(s.id);
      return {
        rollNo: s.rollNo || 'N/A',
        studentName: s.name,
        studentId: s.id,
        obtainedMarks: m ? m.obtainedMarks : null,
        totalMarks: exam.totalMarks,
        percentage: m ? m.percentage : null,
        grade: m ? m.grade : null,
        gradePoint: m ? m.gradePoint : null,
        remarks: m ? m.remarks : null,
        status: m ? m.status : 'NOT_ENTERED',
      };
    });

    const buffer = await generateClassResultExcel(
      {
        examName: exam.name,
        examType: exam.examType,
        subjectName: exam.subject.name,
        subjectCode: exam.subject.code,
        departmentName: exam.department.name,
        semester: exam.semester,
        shift: exam.shift,
        session: exam.session,
        totalMarks: exam.totalMarks,
        passMarks: exam.passMarks,
        instituteName: exam.institute.name,
        status: exam.status,
        teacherName: teacherUser.name || 'Faculty Instructor',
      },
      records,
    );

    const cleanSubjectName = (exam.subject.name || exam.subject.code || 'Subject')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const cleanExamName = (exam.name || 'Exam')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const fileName = `${cleanSubjectName}_${cleanExamName}_Class_Result.xlsx`;
    return { buffer, fileName };
  }

  /**
   * Filter Subjects by Semester for Teacher's Department
   */
  async getTeacherSubjects(
    teacherUserId: string,
    query: { semester?: number; search?: string },
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const semester = query.semester ? Number(query.semester) : undefined;
    const search = query.search?.trim();

    const where: Prisma.SubjectWhereInput = {
      departmentId: teacherProfile.departmentId,
      deletedAt: null,
      ...(semester ? { semester } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { code: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const subjects = await this.prisma.subject.findMany({
      where,
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        name: true,
        code: true,
        semester: true,
        credit: true,
      },
    });

    return {
      success: true,
      department: {
        id: teacherProfile.department.id,
        name: teacherProfile.department.name,
        code: teacherProfile.department.code,
      },
      semester: semester || null,
      total: subjects.length,
      data: subjects,
    };
  }

  /**
   * Get Eligible Students for Result Entry by Semester, Subject, and Session
   */
  async getEligibleMarksStudents(
    teacherUserId: string,
    query: {
      semester: number;
      subjectId?: string;
      session?: string;
      shift?: string;
      search?: string;
    },
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const teacherProfile = teacherUser.teacherProfile!;

    const semester = Number(query.semester);
    if (!semester || isNaN(semester) || semester < 1 || semester > 8) {
      throw new BadRequestException('A valid semester number between 1 and 8 is required');
    }

    const shift = (query.shift as Shift) || teacherProfile.shift;
    const sessionInput = query.session?.trim();
    const sessionPrefix = sessionInput ? sessionInput.split('-')[0] : '';
    const search = query.search?.trim();

    let subject = null;
    if (query.subjectId) {
      subject = await this.prisma.subject.findFirst({
        where: {
          id: query.subjectId,
          departmentId: teacherProfile.departmentId,
          deletedAt: null,
        },
        select: { id: true, name: true, code: true, semester: true },
      });
      if (!subject) {
        throw new NotFoundException('Selected subject not found or does not belong to your department');
      }
    }

    const where: Prisma.StudentProfileWhereInput = {
      instituteId: teacherProfile.instituteId,
      departmentId: teacherProfile.departmentId,
      semester,
      shift,
      deletedAt: null,
      user: {
        status: { in: ['ACTIVE', 'PENDING'] },
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' as const } },
                { phone: { contains: search, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      ...(sessionInput
        ? {
            OR: [
              { session: null },
              { session: '' },
              { session: { equals: sessionInput, mode: 'insensitive' as const } },
              ...(sessionPrefix ? [{ session: { contains: sessionPrefix, mode: 'insensitive' as const } }] : []),
            ],
          }
        : {}),
    };

    const students = await this.prisma.studentProfile.findMany({
      where,
      orderBy: { rollNo: 'asc' },
      select: {
        id: true,
        rollNo: true,
        registrationNo: true,
        semester: true,
        shift: true,
        session: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    return {
      success: true,
      department: {
        id: teacherProfile.department.id,
        name: teacherProfile.department.name,
        code: teacherProfile.department.code,
      },
      semester,
      shift,
      session: sessionInput || null,
      subject: subject || null,
      total: students.length,
      students: students.map((s) => ({
        studentId: s.id,
        userId: s.user.id,
        rollNo: s.rollNo,
        registrationNo: s.registrationNo,
        name: s.user.name,
        email: s.user.email,
        avatarUrl: s.user.avatarUrl,
        semester: s.semester,
        shift: s.shift,
        session: s.session,
      })),
    };
  }

  /**
   * 1-Click Subject Master Academic Overview
   * Aggregates total classes held, attendance presence/absence, and all conducted exams with marks
   */
  async getSubjectMasterOverviewData(
    teacherUserId: string,
    subjectId: string,
    requestedSemester?: number,
  ): Promise<SubjectMasterOverviewData> {
    try {
      const teacher = await this.getAuthorizedTeacher(teacherUserId);
      const profile = teacher.teacherProfile!;

      const subject = await this.prisma.subject.findUnique({
        where: { id: subjectId },
        include: { department: true },
      });

      if (!subject || subject.deletedAt) {
        throw new NotFoundException('Selected subject not found');
      }

      if (profile.departmentId && subject.departmentId !== profile.departmentId) {
        this.logger.warn(
          `Subject ${subject.code} department (${subject.departmentId}) differs from teacher department (${profile.departmentId})`,
        );
      }

      const effectiveSemester =
        requestedSemester && !isNaN(Number(requestedSemester))
          ? Number(requestedSemester)
          : Number(subject.semester) || 1;

      const targetDeptId = profile.departmentId || subject.departmentId;
      const targetShift =
        profile.shift === 'FIRST_SHIFT' || profile.shift === 'SECOND_SHIFT'
          ? profile.shift
          : undefined;

      // 1. Fetch Students
      const students = await this.prisma.studentProfile.findMany({
        where: {
          departmentId: targetDeptId,
          ...(targetShift ? { shift: targetShift as any } : {}),
          semester: effectiveSemester,
          deletedAt: null,
          user: { deletedAt: null },
        },
        orderBy: { rollNo: 'asc' },
        select: {
          id: true,
          rollNo: true,
          user: { select: { name: true } },
        },
      });

      // 2. Fetch Attendance Sessions (both Theory & Practical)
      const attendanceSessions = await this.prisma.attendanceSession.findMany({
        where: {
          departmentId: targetDeptId,
          ...(targetShift ? { shift: targetShift as any } : {}),
          semester: effectiveSemester,
          subjectId: subject.id,
          deletedAt: null,
        },
        include: {
          records: {
            select: {
              studentId: true,
              status: true,
            },
          },
        },
        orderBy: { date: 'asc' },
      });

      // Separate Theory and Practical Sessions
      const theorySessions = attendanceSessions.filter((s) => s.type === 'THEORY');
      const practicalSessions = attendanceSessions.filter((s) => s.type === 'PRACTICAL');

      const theoryClassesHeld = theorySessions.length;
      const practicalClassesHeld = practicalSessions.length;
      const totalClassesHeld = attendanceSessions.length;

      // 3. Fetch Exams Conducted for this Subject & Semester
      const exams = await this.prisma.exam.findMany({
        where: {
          subjectId: subject.id,
          semester: effectiveSemester,
          departmentId: targetDeptId,
          ...(targetShift ? { shift: targetShift as any } : {}),
          deletedAt: null,
        },
        orderBy: { createdAt: 'asc' },
        include: {
          marks: {
            where: { deletedAt: null },
            select: {
              studentId: true,
              obtainedMarks: true,
              percentage: true,
              grade: true,
              gradePoint: true,
            },
          },
        },
      });

      const examSummaries = exams.map((e) => ({
        examId: e.id,
        examName: e.name,
        examType: e.examType,
        totalMarks: Number(e.totalMarks) || 0,
      }));

      // 4. Map students with Theory + Practical Attendance + Exam Marks
      let totalAttendanceSum = 0;
      let totalMarksPctSum = 0;
      let activeMarksCount = 0;

      const studentOverviews = students.map((st, idx) => {
        // Theory Attendance
        let theoryPresent = 0;
        for (const sess of theorySessions) {
          const rec = sess.records.find((r) => r.studentId === st.id);
          if (rec?.status === 'PRESENT') theoryPresent++;
        }
        const theoryAbsent = Math.max(0, theoryClassesHeld - theoryPresent);
        const theoryAttdPct =
          theoryClassesHeld > 0 ? Math.round((theoryPresent / theoryClassesHeld) * 1000) / 10 : 0;

        // Practical Attendance
        let practicalPresent = 0;
        for (const sess of practicalSessions) {
          const rec = sess.records.find((r) => r.studentId === st.id);
          if (rec?.status === 'PRESENT') practicalPresent++;
        }
        const practicalAbsent = Math.max(0, practicalClassesHeld - practicalPresent);
        const practicalAttdPct =
          practicalClassesHeld > 0
            ? Math.round((practicalPresent / practicalClassesHeld) * 1000) / 10
            : 0;

        // Overall Combined Attendance
        const totalPresent = theoryPresent + practicalPresent;
        const totalAbsent = theoryAbsent + practicalAbsent;
        const attdPct =
          totalClassesHeld > 0 ? Math.round((totalPresent / totalClassesHeld) * 1000) / 10 : 0;
        totalAttendanceSum += attdPct;

        // Exam marks
        const examMarksRecord: Record<
          string,
          { obtainedMarks: number | null; percentage: number | null; grade: string | null }
        > = {};
        let totalObt = 0;
        let totalMax = 0;

        for (const ex of exams) {
          const mark = ex.marks.find((m) => m.studentId === st.id);
          const maxM = Number(ex.totalMarks) || 0;
          totalMax += maxM;

          if (mark && mark.obtainedMarks !== null && !isNaN(Number(mark.obtainedMarks))) {
            const obt = Number(mark.obtainedMarks);
            totalObt += obt;
            examMarksRecord[ex.id] = {
              obtainedMarks: obt,
              percentage: mark.percentage !== null ? Number(mark.percentage) : null,
              grade: mark.grade,
            };
          } else {
            examMarksRecord[ex.id] = {
              obtainedMarks: null,
              percentage: null,
              grade: null,
            };
          }
        }

        let overallPct = 0;
        let overallGrade = 'N/A';
        let overallGradePoint = 0;

        if (totalMax > 0 && !isNaN(totalMax) && !isNaN(totalObt)) {
          overallPct = Math.round((totalObt / totalMax) * 1000) / 10;
          const clampedObt = Math.min(Math.max(0, totalObt), totalMax);
          try {
            const calc = calculateGrade(clampedObt, totalMax);
            overallGrade = calc.grade;
            overallGradePoint = calc.gradePoint;
          } catch {
            overallGrade = overallPct >= 40 ? 'D' : 'F';
            overallGradePoint = overallPct >= 40 ? 2.0 : 0;
          }
          totalMarksPctSum += overallPct;
          activeMarksCount++;
        }

        const remarks =
          overallGrade === 'A+' || overallGrade === 'A'
            ? 'Outstanding'
            : overallGrade === 'F'
              ? 'Needs Improvement'
              : 'Satisfactory';

        const cleanRoll = String(st.rollNo || 'N/A').replace(/^#+/, '');

        return {
          sl: idx + 1,
          studentId: st.id,
          rollNo: cleanRoll,
          studentName: st.user?.name || 'Unnamed Student',
          theoryClassesHeld,
          theoryPresent,
          theoryAbsent,
          theoryAttdPct,
          practicalClassesHeld,
          practicalPresent,
          practicalAbsent,
          practicalAttdPct,
          totalClassesHeld,
          totalPresent,
          totalAbsent,
          attendancePercentage: attdPct,
          examMarks: examMarksRecord,
          totalMarksObtained: totalObt,
          totalMaxMarks: totalMax,
          overallPercentage: overallPct,
          overallGrade,
          overallGradePoint,
          remarks,
        };
      });

      const classAvgAttendance =
        students.length > 0 ? Math.round((totalAttendanceSum / students.length) * 10) / 10 : 0;
      const classAvgMarksPct =
        activeMarksCount > 0 ? Math.round((totalMarksPctSum / activeMarksCount) * 10) / 10 : 0;

      return {
        instituteName: profile.institute?.name || 'Edunova Polytechnic Institute',
        departmentName: profile.department?.name || 'Computer Science & Technology',
        semester: effectiveSemester,
        shift: profile.shift || 'FIRST_SHIFT',
        subjectName: subject.name,
        subjectCode: subject.code,
        teacherName: teacher.name,
        theoryClassesHeld,
        practicalClassesHeld,
        totalClassesHeld,
        classAvgAttendance,
        classAvgMarksPct,
        exams: examSummaries,
        students: studentOverviews,
      };
    } catch (err: unknown) {
      this.logger.error(
        `Error in getSubjectMasterOverviewData for teacher ${teacherUserId}, subject ${subjectId}: ${(err as Error)?.message}`,
        (err as Error)?.stack,
      );
      if (err instanceof HttpException) {
        throw err;
      }
      throw new BadRequestException(
        (err as Error)?.message || 'Failed to retrieve subject master overview records.',
      );
    }
  }

  /**
   * Generate 1-Click Subject Master Academic Overview PDF
   */
  async downloadSubjectMasterOverviewPdf(
    teacherUserId: string,
    subjectId: string,
    requestedSemester?: number,
  ) {
    const data = await this.getSubjectMasterOverviewData(teacherUserId, subjectId, requestedSemester);
    const buffer = await generateMasterOverviewPdf(data);
    const fileName = `Master_Overview_${data.subjectCode}_Sem${data.semester}.pdf`;
    return { buffer, fileName };
  }
}
