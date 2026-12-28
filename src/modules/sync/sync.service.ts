import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';
import { calculateGrade } from '../dashboard/teacher/marks/utils/grading.util.js';
import {
  SyncAction,
  type SyncMutationItemDto,
  type SyncPushDto,
} from './dto/sync-push.dto.js';

export interface SyncMutationResult {
  clientMutationId: string;
  action: SyncAction;
  status: 'APPLIED' | 'ALREADY_PROCESSED' | 'FAILED';
  error?: string;
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Process a batch of offline mutations idempotently.
   * Each mutation is wrapped in a transaction and checked against `sync_mutations`.
   */
  async pushMutations(user: AuthenticatedUserContext, dto: SyncPushDto) {
    const results: SyncMutationResult[] = [];

    for (const item of dto.mutations) {
      try {
        const status = await this.prisma.$transaction(async (tx) => {
          const existing = await tx.syncMutation.findUnique({
            where: { id: item.clientMutationId },
          });

          if (existing) {
            return 'ALREADY_PROCESSED' as const;
          }

          await this.applyMutation(tx, user, item);

          await tx.syncMutation.create({
            data: {
              id: item.clientMutationId,
              userId: user.id,
              action: item.action,
            },
          });

          return 'APPLIED' as const;
        });

        results.push({
          clientMutationId: item.clientMutationId,
          action: item.action,
          status,
        });
      } catch (err: any) {
        this.logger.warn(
          `Sync mutation failed [${item.clientMutationId}] (${item.action}): ${err.message}`,
        );
        results.push({
          clientMutationId: item.clientMutationId,
          action: item.action,
          status: 'FAILED',
          error: err.message || 'Unknown sync error',
        });
      }
    }

    return {
      serverTime: new Date().toISOString(),
      results,
    };
  }

  private async applyMutation(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    item: SyncMutationItemDto,
  ) {
    switch (item.action) {
      case SyncAction.MARK_ATTENDANCE:
        return this.handleMarkAttendance(tx, user, item.payload);
      case SyncAction.PRE_ENROLL_STUDENTS:
        return this.handlePreEnrollStudents(tx, user, item.payload);
      case SyncAction.CREATE_EXAM:
        return this.handleCreateExam(tx, user, item.payload);
      case SyncAction.SAVE_MARKS:
        return this.handleSaveMarks(tx, user, item.payload);
      case SyncAction.PUBLISH_RESULT:
        return this.handlePublishResult(tx, user, item.payload);
      case SyncAction.DELETE_EXAM:
        return this.handleDeleteExam(tx, user, item.payload);
      case SyncAction.CREATE_DIARY_ENTRY:
        return this.handleCreateDiaryEntry(tx, user, item.payload);
      case SyncAction.UPDATE_DIARY_ENTRY:
        return this.handleUpdateDiaryEntry(tx, user, item.payload);
      case SyncAction.DELETE_DIARY_ENTRY:
        return this.handleDeleteDiaryEntry(tx, user, item.payload);
      case SyncAction.SELECT_STUDENT_PROBIDHAN:
        return this.handleSelectStudentProbidhan(tx, user, item.payload);
      case SyncAction.UPSERT_STUDENT_RESULT:
        return this.handleUpsertStudentResult(tx, user, item.payload);
      case SyncAction.DELETE_STUDENT_RESULT:
        return this.handleDeleteStudentResult(tx, user, item.payload);
      case SyncAction.UPDATE_STUDENT_PROFILE:
        return this.handleUpdateStudentProfile(tx, user, item.payload);
      case SyncAction.UPDATE_USER_PROFILE:
        return this.handleUpdateUserProfile(tx, user, item.payload);
      case SyncAction.MARK_NOTIFICATION_READ:
        return this.handleMarkNotificationRead(tx, user, item.payload);
      case SyncAction.MARK_ALL_NOTIFICATIONS_READ:
        return this.handleMarkAllNotificationsRead(tx, user);
      case SyncAction.DELETE_NOTIFICATION:
        return this.handleDeleteNotification(tx, user, item.payload);
      default:
        throw new BadRequestException(`Unsupported sync action: ${item.action}`);
    }
  }

  private assertApprovedTeacher(user: AuthenticatedUserContext) {
    if (user.role !== 'TEACHER' || !user.teacherProfile) {
      throw new ForbiddenException('Only teachers can perform this action');
    }
    if (user.teacherProfile.approvalStatus !== 'APPROVED') {
      throw new ForbiddenException('Teacher account is pending administrator approval');
    }
    if (!user.teacherProfile.departmentId || !user.teacherProfile.shift) {
      throw new BadRequestException('Teacher profile is missing department or shift');
    }
    return user.teacherProfile;
  }

  private async handleMarkAttendance(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const { id, sessionId, subjectId, date, type = 'THEORY', remarks, records } = payload;
    const targetId = id ?? sessionId;

    if (!subjectId || !date || !Array.isArray(records)) {
      throw new BadRequestException('subjectId, date, and records array are required');
    }

    const subject = await tx.subject.findUnique({ where: { id: subjectId } });
    if (!subject || subject.deletedAt || subject.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('Subject not found or not in your department');
    }

    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new BadRequestException('Invalid attendance date');
    }

    const session = await tx.attendanceSession.upsert({
      where: {
        departmentId_subjectId_semester_shift_date_type: {
          departmentId: teacher.departmentId!,
          subjectId: subject.id,
          semester: subject.semester,
          shift: teacher.shift!,
          date: parsedDate,
          type,
        },
      },
      create: {
        ...(targetId ? { id: targetId } : {}),
        instituteId: teacher.instituteId,
        departmentId: teacher.departmentId!,
        teacherId: teacher.id,
        subjectId: subject.id,
        semester: subject.semester,
        shift: teacher.shift!,
        type,
        date: parsedDate,
        remarks: remarks ?? null,
        status: 'FINALIZED',
      },
      update: {
        teacherId: teacher.id,
        remarks: remarks ?? undefined,
        deletedAt: null,
      },
    });

    for (const rec of records) {
      if (!rec?.studentId || !rec?.status) continue;
      await tx.attendanceRecord.upsert({
        where: {
          sessionId_studentId: {
            sessionId: session.id,
            studentId: rec.studentId,
          },
        },
        create: {
          ...(rec.id ? { id: rec.id } : {}),
          sessionId: session.id,
          studentId: rec.studentId,
          status: rec.status,
          remarks: rec.remarks ?? null,
        },
        update: {
          status: rec.status,
          remarks: rec.remarks ?? null,
          deletedAt: null,
        },
      });
    }
  }

  private async handleCreateExam(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const {
      id,
      examId,
      subjectId,
      session,
      name,
      examName,
      examType = 'MID_TERM',
      totalMarks,
      passMarks,
      examDate,
      remarks,
      publish,
    } = payload;

    const targetId = id ?? examId;
    const resolvedName = (name ?? examName)?.toString().trim();
    const resolvedSession = session?.toString().trim() || `${new Date().getFullYear()}`;

    if (!subjectId || !resolvedName || typeof totalMarks !== 'number') {
      throw new BadRequestException('subjectId, name/examName, and totalMarks are required');
    }

    const subject = await tx.subject.findUnique({ where: { id: subjectId } });
    if (!subject || subject.deletedAt || subject.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('Subject not found or not in your department');
    }

    const initialStatus = publish ? 'PUBLISHED' : 'DRAFT';
    const now = new Date();

    await tx.exam.upsert({
      where: {
        departmentId_subjectId_semester_shift_session_name: {
          departmentId: teacher.departmentId!,
          subjectId: subject.id,
          semester: subject.semester,
          shift: teacher.shift!,
          session: resolvedSession,
          name: resolvedName,
        },
      },
      create: {
        ...(targetId ? { id: targetId } : {}),
        instituteId: teacher.instituteId,
        departmentId: teacher.departmentId!,
        teacherId: teacher.id,
        subjectId: subject.id,
        semester: subject.semester,
        shift: teacher.shift!,
        session: resolvedSession,
        name: resolvedName,
        examType,
        totalMarks,
        passMarks: passMarks ?? null,
        examDate: examDate ? new Date(examDate) : null,
        remarks: remarks ?? null,
        status: initialStatus,
        publishedAt: publish ? now : null,
      },
      update: {
        examType,
        totalMarks,
        passMarks: passMarks ?? null,
        examDate: examDate ? new Date(examDate) : null,
        remarks: remarks ?? null,
        ...(publish ? { status: 'PUBLISHED', publishedAt: now } : {}),
        deletedAt: null,
      },
    });
  }

  private async handleSaveMarks(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const { examId, marks } = payload;

    if (!examId || !Array.isArray(marks)) {
      throw new BadRequestException('examId and marks array are required');
    }

    const exam = await tx.exam.findUnique({ where: { id: examId } });
    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }
    if (exam.instituteId !== teacher.instituteId || exam.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('You are not authorized to enter marks for this exam');
    }

    for (const entry of marks) {
      if (!entry?.studentId || typeof entry?.obtainedMarks !== 'number') continue;
      const gradeResult = calculateGrade(
        entry.obtainedMarks,
        exam.totalMarks,
        exam.passMarks,
      );

      await tx.studentMark.upsert({
        where: {
          examId_studentId: {
            examId: exam.id,
            studentId: entry.studentId,
          },
        },
        create: {
          ...(entry.id ? { id: entry.id } : {}),
          examId: exam.id,
          studentId: entry.studentId,
          obtainedMarks: entry.obtainedMarks,
          totalMarks: exam.totalMarks,
          percentage: gradeResult.percentage,
          grade: gradeResult.grade,
          gradePoint: gradeResult.gradePoint,
          remarks: entry.remarks ?? null,
          status: exam.status,
        },
        update: {
          obtainedMarks: entry.obtainedMarks,
          totalMarks: exam.totalMarks,
          percentage: gradeResult.percentage,
          grade: gradeResult.grade,
          gradePoint: gradeResult.gradePoint,
          remarks: entry.remarks ?? null,
          deletedAt: null,
        },
      });
    }
  }

  private async handlePublishResult(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const { examId, id, status = 'PUBLISHED' } = payload;
    const targetExamId = examId ?? id;

    if (!targetExamId) {
      throw new BadRequestException('examId is required');
    }
    if (status !== 'PUBLISHED' && status !== 'DRAFT') {
      throw new BadRequestException('status must be PUBLISHED or DRAFT');
    }

    const exam = await tx.exam.findUnique({ where: { id: targetExamId } });
    if (!exam || exam.deletedAt) {
      throw new NotFoundException('Exam not found');
    }
    if (exam.instituteId !== teacher.instituteId || exam.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('You are not authorized to publish this exam');
    }

    const now = new Date();
    await tx.exam.update({
      where: { id: exam.id },
      data: {
        status,
        publishedAt: status === 'PUBLISHED' ? (exam.publishedAt ?? now) : null,
      },
    });

    await tx.studentMark.updateMany({
      where: { examId: exam.id, deletedAt: null },
      data: { status },
    });
  }

  private async handleDeleteExam(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const targetExamId = payload.examId ?? payload.id;

    if (!targetExamId) {
      throw new BadRequestException('examId is required');
    }

    const exam = await tx.exam.findUnique({ where: { id: targetExamId } });
    if (!exam || exam.deletedAt) {
      return; // Idempotent delete
    }
    if (exam.instituteId !== teacher.instituteId || exam.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('You are not authorized to delete this exam');
    }

    const now = new Date();
    await tx.exam.update({
      where: { id: exam.id },
      data: { deletedAt: now },
    });
    await tx.studentMark.updateMany({
      where: { examId: exam.id, deletedAt: null },
      data: { deletedAt: now },
    });
  }

  private async handlePreEnrollStudents(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const { semester, session, students } = payload;

    if (!semester || !Array.isArray(students) || students.length === 0) {
      throw new BadRequestException('semester and non-empty students array are required');
    }

    const dummyHash = '$argon2id$v=19$m=65536,t=3,p=4$unclaimed_dummy_password_hash$edunova';

    for (const st of students) {
      if (!st?.rollNo || !st?.name) continue;
      const roll = st.rollNo.toString().trim();

      const existing = await tx.studentProfile.findFirst({
        where: {
          instituteId: teacher.instituteId,
          departmentId: teacher.departmentId!,
          shift: teacher.shift!,
          rollNo: roll,
          deletedAt: null,
        },
      });
      if (existing) {
        continue; // Idempotent: skip if already enrolled
      }

      const placeholderEmail = `unclaimed_${teacher.departmentId!.slice(0, 6)}_${teacher.shift}_${roll}_${Date.now()}_${randomUUID().slice(0, 4)}@edunova.local`;
      const createdUser = await tx.user.create({
        data: {
          ...(st.userId ? { id: st.userId } : {}),
          name: st.name.toString().trim(),
          email: placeholderEmail,
          phone: st.phone?.toString().trim() || null,
          password: dummyHash,
          role: 'STUDENT',
          status: 'PENDING',
        },
      });

      await tx.studentProfile.create({
        data: {
          ...(st.id ? { id: st.id } : {}),
          userId: createdUser.id,
          instituteId: teacher.instituteId,
          departmentId: teacher.departmentId!,
          shift: teacher.shift!,
          semester: Number(semester),
          rollNo: roll,
          registrationNo: st.registrationNo?.toString().trim() || null,
          session: session?.toString().trim() || null,
          gender: st.gender || null,
          guardianName: st.guardianName?.toString().trim() || null,
          guardianPhone: st.guardianPhone?.toString().trim() || null,
          isClaimed: false,
        },
      });
    }
  }

  private async handleCreateDiaryEntry(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const teacher = this.assertApprovedTeacher(user);
    const {
      id,
      subjectId,
      semester,
      date,
      chapter,
      topicsTaught,
      nextClassPlan,
      classNoteUrl,
      classNoteTitle,
      hasExam,
      examTitle,
      examDate,
      examType,
      examSyllabus,
    } = payload;

    if (!subjectId || !topicsTaught) {
      throw new BadRequestException('subjectId and topicsTaught are required');
    }

    const subject = await tx.subject.findUnique({
      where: { id: subjectId },
      include: { department: true },
    });
    if (!subject || subject.deletedAt || subject.departmentId !== teacher.departmentId) {
      throw new ForbiddenException('Subject not found or not in your department');
    }

    const entryId = id || randomUUID();
    const effectiveSemester = semester ? Number(semester) : subject.semester;
    const nowIso = new Date().toISOString();

    const metadata = {
      id: entryId,
      subjectId: subject.id,
      subjectName: subject.name,
      subjectCode: subject.code,
      semester: effectiveSemester,
      shift: teacher.shift!,
      departmentId: teacher.departmentId!,
      departmentName: subject.department?.name || '',
      teacherId: user.id,
      teacherName: user.name,
      date: date || nowIso.split('T')[0],
      chapter: chapter?.toString().trim(),
      topicsTaught: topicsTaught.toString().trim(),
      nextClassPlan: nextClassPlan?.toString().trim(),
      classNoteUrl: classNoteUrl?.toString().trim(),
      classNoteTitle: classNoteTitle?.toString().trim(),
      hasExam: Boolean(hasExam),
      examTitle: examTitle?.toString().trim(),
      examDate: examDate || undefined,
      examType: examType || 'CLASS_TEST',
      examSyllabus: examSyllabus?.toString().trim(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await tx.auditLog.create({
      data: {
        id: entryId,
        actorId: user.id,
        action: 'CLASS_DIARY_ENTRY',
        entityType: 'SUBJECT',
        entityId: subject.id,
        metadata: metadata as any,
      },
    });
  }

  private async handleUpdateDiaryEntry(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    this.assertApprovedTeacher(user);
    const targetId = payload.id ?? payload.diaryId;
    if (!targetId) {
      throw new BadRequestException('Diary entry id is required');
    }

    let log = await tx.auditLog.findUnique({ where: { id: targetId } });
    if (!log) {
      const teacherLogs = await tx.auditLog.findMany({
        where: { action: 'CLASS_DIARY_ENTRY', actorId: user.id },
      });
      log = teacherLogs.find((l) => (l.metadata as any)?.id === targetId) || null;
    }
    if (!log || log.action !== 'CLASS_DIARY_ENTRY') {
      throw new NotFoundException('Class diary entry not found');
    }
    if (log.actorId !== user.id) {
      throw new ForbiddenException('You can only update your own diary entries');
    }

    const prev = (log.metadata as Record<string, any>) || {};
    const updatedMetadata = {
      ...prev,
      ...(payload.subjectId !== undefined && { subjectId: payload.subjectId }),
      ...(payload.semester !== undefined && { semester: Number(payload.semester) }),
      ...(payload.date !== undefined && { date: payload.date }),
      ...(payload.chapter !== undefined && { chapter: payload.chapter?.toString().trim() }),
      ...(payload.topicsTaught !== undefined && { topicsTaught: payload.topicsTaught?.toString().trim() }),
      ...(payload.nextClassPlan !== undefined && { nextClassPlan: payload.nextClassPlan?.toString().trim() }),
      ...(payload.classNoteUrl !== undefined && { classNoteUrl: payload.classNoteUrl?.toString().trim() }),
      ...(payload.classNoteTitle !== undefined && { classNoteTitle: payload.classNoteTitle?.toString().trim() }),
      ...(payload.hasExam !== undefined && { hasExam: Boolean(payload.hasExam) }),
      ...(payload.examTitle !== undefined && { examTitle: payload.examTitle?.toString().trim() }),
      ...(payload.examDate !== undefined && { examDate: payload.examDate }),
      ...(payload.examType !== undefined && { examType: payload.examType }),
      ...(payload.examSyllabus !== undefined && { examSyllabus: payload.examSyllabus?.toString().trim() }),
      updatedAt: new Date().toISOString(),
    };

    await tx.auditLog.update({
      where: { id: log.id },
      data: {
        entityId: updatedMetadata.subjectId,
        metadata: updatedMetadata as any,
      },
    });
  }

  private async handleDeleteDiaryEntry(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    this.assertApprovedTeacher(user);
    const targetId = payload.id ?? payload.diaryId;
    if (!targetId) {
      throw new BadRequestException('Diary entry id is required');
    }

    let log = await tx.auditLog.findUnique({ where: { id: targetId } });
    if (!log) {
      const teacherLogs = await tx.auditLog.findMany({
        where: { action: 'CLASS_DIARY_ENTRY', actorId: user.id },
      });
      log = teacherLogs.find((l) => (l.metadata as any)?.id === targetId) || null;
    }
    if (!log || log.action !== 'CLASS_DIARY_ENTRY') {
      return; // Idempotent delete
    }
    if (log.actorId !== user.id) {
      throw new ForbiddenException('You can only delete your own diary entries');
    }

    await tx.auditLog.delete({ where: { id: log.id } });
  }

  private async handleSelectStudentProbidhan(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    if (user.role !== 'STUDENT' || !user.studentProfile) {
      throw new ForbiddenException('Only students can select a probidhan');
    }
    const { probidhanId } = payload;
    if (!probidhanId) {
      throw new BadRequestException('probidhanId is required');
    }

    const probidhan = await tx.probidhan.findFirst({
      where: { id: probidhanId, isActive: true, deletedAt: null },
    });
    if (!probidhan) {
      throw new NotFoundException('Active Probidhan not found');
    }

    await tx.studentProfile.update({
      where: { id: user.studentProfile.id },
      data: { probidhanId: probidhan.id },
    });
  }

  private async handleUpsertStudentResult(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    if (user.role !== 'STUDENT' || !user.studentProfile) {
      throw new ForbiddenException('Only students can save semester results');
    }
    const student = user.studentProfile;
    const studentRecord = await tx.studentProfile.findUnique({
      where: { id: student.id },
      select: { probidhanId: true },
    });
    const semester = Number(payload.semester ?? student.semester);
    const gpa = Number(payload.gpa);
    const departmentId = payload.departmentId ?? student.departmentId;
    const probidhanId = payload.probidhanId ?? studentRecord?.probidhanId;

    if (!departmentId || !probidhanId || Number.isNaN(gpa) || gpa < 0 || gpa > 4 || semester < 1 || semester > 8) {
      throw new BadRequestException('Valid departmentId, probidhanId, semester (1-8), and gpa (0-4) are required');
    }

    if (!studentRecord?.probidhanId) {
      await tx.studentProfile.update({
        where: { id: student.id },
        data: { probidhanId },
      });
    }

    const isReferred = gpa === 0 ? true : Boolean(payload.isReferred);

    await tx.studentResult.upsert({
      where: {
        studentId_semester: {
          studentId: student.id,
          semester,
        },
      },
      create: {
        ...(payload.id ? { id: payload.id } : {}),
        studentId: student.id,
        departmentId,
        probidhanId,
        semester,
        gpa,
        isReferred,
      },
      update: {
        departmentId,
        probidhanId,
        gpa,
        isReferred,
      },
    });
  }

  private async handleDeleteStudentResult(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    if (user.role !== 'STUDENT' || !user.studentProfile) {
      throw new ForbiddenException('Only students can delete semester results');
    }
    const semester = Number(payload.semester);
    if (!semester || semester < 1 || semester > 8) {
      throw new BadRequestException('Valid semester (1-8) is required');
    }

    await tx.studentResult.deleteMany({
      where: {
        studentId: user.studentProfile.id,
        semester,
      },
    });
  }

  private async handleUpdateUserProfile(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    await tx.user.update({
      where: { id: user.id },
      data: {
        ...(payload.name ? { name: payload.name.toString().trim() } : {}),
        ...(payload.phone !== undefined ? { phone: payload.phone?.toString().trim() || null } : {}),
        ...(payload.avatarUrl !== undefined ? { avatarUrl: payload.avatarUrl?.toString().trim() || null } : {}),
      },
    });

    if (user.role === 'STUDENT' && user.studentProfile && payload.studentProfile) {
      await this.handleUpdateStudentProfile(tx, user, payload.studentProfile);
    } else if (user.role === 'TEACHER' && user.teacherProfile && payload.teacherProfile) {
      const tp = payload.teacherProfile;
      await tx.teacherProfile.update({
        where: { id: user.teacherProfile.id },
        data: {
          ...(tp.designation !== undefined && { designation: tp.designation }),
        },
      });
    }
  }

  private async handleMarkNotificationRead(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const id = payload.id ?? payload.notificationId;
    if (!id) {
      throw new BadRequestException('Notification id is required');
    }

    const log = await tx.auditLog.findFirst({
      where: { id, entityType: 'STUDENT_NOTIFICATION', entityId: user.id },
    });
    if (!log) return;

    const meta = (log.metadata as Record<string, any>) || {};
    await tx.auditLog.update({
      where: { id: log.id },
      data: {
        metadata: {
          ...meta,
          isRead: true,
          readAt: meta.readAt || new Date().toISOString(),
        } as any,
      },
    });
  }

  private async handleMarkAllNotificationsRead(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
  ) {
    const logs = await tx.auditLog.findMany({
      where: { entityType: 'STUDENT_NOTIFICATION', entityId: user.id },
    });
    const nowIso = new Date().toISOString();

    for (const log of logs) {
      const meta = (log.metadata as Record<string, any>) || {};
      if (meta.isRead) continue;
      await tx.auditLog.update({
        where: { id: log.id },
        data: {
          metadata: {
            ...meta,
            isRead: true,
            readAt: nowIso,
          } as any,
        },
      });
    }
  }

  private async handleDeleteNotification(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    const id = payload.id ?? payload.notificationId;
    if (!id) {
      throw new BadRequestException('Notification id is required');
    }

    await tx.auditLog.deleteMany({
      where: { id, entityType: 'STUDENT_NOTIFICATION', entityId: user.id },
    });
  }

  private async handleUpdateStudentProfile(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUserContext,
    payload: Record<string, any>,
  ) {
    if (user.role !== 'STUDENT' || !user.studentProfile) {
      throw new ForbiddenException('Only students can update their student profile');
    }

    const allowedData: Prisma.StudentProfileUpdateInput = {};
    if (payload.bloodGroup !== undefined) allowedData.bloodGroup = payload.bloodGroup;
    if (payload.guardianName !== undefined) allowedData.guardianName = payload.guardianName;
    if (payload.guardianPhone !== undefined) allowedData.guardianPhone = payload.guardianPhone;
    if (payload.address !== undefined) allowedData.address = payload.address;
    if (payload.gender !== undefined) allowedData.gender = payload.gender;

    await tx.studentProfile.update({
      where: { id: user.studentProfile.id },
      data: allowedData,
    });
  }

  private async pullSharedContext(
    user: AuthenticatedUserContext,
    instituteId: string | undefined,
    sinceDate: Date,
  ) {
    const [userRow, notificationLogs, probidhans, departments, institutes] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          avatarUrl: true,
          role: true,
          status: true,
          updatedAt: true,
          studentProfile: {
            include: {
              institute: { select: { id: true, name: true, code: true } },
              department: { select: { id: true, name: true, code: true } },
            },
          },
          teacherProfile: {
            include: {
              institute: { select: { id: true, name: true, code: true } },
              department: { select: { id: true, name: true, code: true } },
            },
          },
        },
      }),
      this.prisma.auditLog.findMany({
        where: {
          entityType: 'STUDENT_NOTIFICATION',
          entityId: user.id,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.probidhan.findMany({
        where: { isActive: true, updatedAt: { gt: sinceDate } },
      }),
      this.prisma.department.findMany({
        where: { updatedAt: { gt: sinceDate } },
      }),
      instituteId
        ? this.prisma.institute.findMany({
            where: { id: instituteId, updatedAt: { gt: sinceDate } },
          })
        : Promise.resolve([]),
    ]);

    const notifications = notificationLogs.map((log) => {
      const meta = (log.metadata as Record<string, any>) || {};
      return {
        id: log.id,
        recipientUserId: user.id,
        senderUserId: meta.senderUserId || log.actorId || undefined,
        senderName: meta.senderName || 'Academic Office',
        senderRole: meta.senderRole || 'TEACHER',
        type: meta.type || 'SYSTEM_NOTICE',
        title: meta.title || 'Academic Update',
        message: meta.message || '',
        route: meta.route || '/dashboard/student',
        isRead: !!meta.isRead,
        readAt: meta.readAt || null,
        createdAt: meta.createdAt || log.createdAt.toISOString(),
        metadata: meta.metadata || {},
      };
    });

    return {
      profile: userRow,
      notifications,
      probidhans,
      departments,
      institutes,
    };
  }

  /**
   * Delta Pull: returns all records updated (or soft-deleted) after `since`,
   * strictly scoped to the authenticated user's role and institute.
   */
  async pullChanges(user: AuthenticatedUserContext, since?: string) {
    const sinceDate = since ? new Date(since) : new Date(0);
    if (Number.isNaN(sinceDate.getTime())) {
      throw new BadRequestException('Invalid since timestamp');
    }

    const serverTime = new Date().toISOString();

    if (user.role === 'TEACHER' && user.teacherProfile) {
      const profile = user.teacherProfile;
      const shared = await this.pullSharedContext(user, profile.instituteId, sinceDate);

      if (!profile.departmentId || !profile.shift) {
        return {
          serverTime,
          since: sinceDate.toISOString(),
          changes: {
            ...shared,
            subjects: [],
            students: [],
            attendanceSessions: [],
            attendanceRecords: [],
            exams: [],
            studentMarks: [],
            diaryEntries: [],
            studentResults: [],
          },
        };
      }

      const [subjects, students, attendanceSessions, attendanceRecords, exams, studentMarks, diaryLogs] =
        await Promise.all([
          this.prisma.subject.findMany({
            where: { departmentId: profile.departmentId, updatedAt: { gt: sinceDate } },
          }),
          this.prisma.studentProfile.findMany({
            where: {
              instituteId: profile.instituteId,
              departmentId: profile.departmentId,
              shift: profile.shift,
              updatedAt: { gt: sinceDate },
            },
            include: {
              user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, status: true } },
            },
          }),
          this.prisma.attendanceSession.findMany({
            where: {
              instituteId: profile.instituteId,
              departmentId: profile.departmentId,
              shift: profile.shift,
              updatedAt: { gt: sinceDate },
            },
          }),
          this.prisma.attendanceRecord.findMany({
            where: {
              updatedAt: { gt: sinceDate },
              session: {
                instituteId: profile.instituteId,
                departmentId: profile.departmentId,
                shift: profile.shift,
              },
            },
          }),
          this.prisma.exam.findMany({
            where: {
              instituteId: profile.instituteId,
              departmentId: profile.departmentId,
              shift: profile.shift,
              updatedAt: { gt: sinceDate },
            },
          }),
          this.prisma.studentMark.findMany({
            where: {
              updatedAt: { gt: sinceDate },
              exam: {
                instituteId: profile.instituteId,
                departmentId: profile.departmentId,
                shift: profile.shift,
              },
            },
          }),
          this.prisma.auditLog.findMany({
            where: {
              action: 'CLASS_DIARY_ENTRY',
              actorId: user.id,
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
        ]);

      const diaryEntries = diaryLogs.map((log) => ({
        ...((log.metadata as Record<string, any>) || {}),
        logId: log.id,
      }));

      return {
        serverTime,
        since: sinceDate.toISOString(),
        changes: {
          ...shared,
          subjects,
          students,
          attendanceSessions,
          attendanceRecords,
          exams,
          studentMarks,
          diaryEntries,
          studentResults: [],
        },
      };
    }

    if (user.role === 'STUDENT' && user.studentProfile) {
      const profile = user.studentProfile;
      const shared = await this.pullSharedContext(user, profile.instituteId, sinceDate);

      const [
        subjects,
        students,
        attendanceSessions,
        attendanceRecords,
        exams,
        studentMarks,
        studentResults,
        diaryLogs,
      ] = await Promise.all([
        profile.departmentId
          ? this.prisma.subject.findMany({
              where: { departmentId: profile.departmentId, updatedAt: { gt: sinceDate } },
            })
          : Promise.resolve([]),
        this.prisma.studentProfile.findMany({
          where: { id: profile.id, updatedAt: { gt: sinceDate } },
          include: {
            user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, status: true } },
          },
        }),
        profile.departmentId && profile.shift
          ? this.prisma.attendanceSession.findMany({
              where: {
                instituteId: profile.instituteId,
                departmentId: profile.departmentId,
                shift: profile.shift,
                updatedAt: { gt: sinceDate },
              },
            })
          : Promise.resolve([]),
        this.prisma.attendanceRecord.findMany({
          where: { studentId: profile.id, updatedAt: { gt: sinceDate } },
        }),
        profile.departmentId && profile.shift
          ? this.prisma.exam.findMany({
              where: {
                instituteId: profile.instituteId,
                departmentId: profile.departmentId,
                shift: profile.shift,
                status: 'PUBLISHED',
                updatedAt: { gt: sinceDate },
              },
            })
          : Promise.resolve([]),
        this.prisma.studentMark.findMany({
          where: {
            studentId: profile.id,
            status: 'PUBLISHED',
            updatedAt: { gt: sinceDate },
          },
        }),
        this.prisma.studentResult.findMany({
          where: {
            studentId: profile.id,
            updatedAt: { gt: sinceDate },
          },
          orderBy: { semester: 'asc' },
        }),
        this.prisma.auditLog.findMany({
          where: { action: 'CLASS_DIARY_ENTRY' },
          orderBy: { createdAt: 'desc' },
          take: 150,
        }),
      ]);

      const diaryEntries = diaryLogs
        .map((log) => ({
          ...((log.metadata as Record<string, any>) || {}),
          logId: log.id,
        }))
        .filter(
          (entry: Record<string, any>) =>
            (!profile.departmentId || entry.departmentId === profile.departmentId) &&
            (!profile.shift || entry.shift === profile.shift),
        );

      return {
        serverTime,
        since: sinceDate.toISOString(),
        changes: {
          ...shared,
          subjects,
          students,
          attendanceSessions,
          attendanceRecords,
          exams,
          studentMarks,
          diaryEntries,
          studentResults,
        },
      };
    }

    return {
      serverTime,
      since: sinceDate.toISOString(),
      changes: {
        subjects: [],
        students: [],
        attendanceSessions: [],
        attendanceRecords: [],
        exams: [],
        studentMarks: [],
        diaryEntries: [],
        studentResults: [],
        notifications: [],
        probidhans: [],
        departments: [],
        institutes: [],
      },
    };
  }
}
