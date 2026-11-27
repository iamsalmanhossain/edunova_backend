import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../core/prisma/prisma.service.js';
import { NotificationService } from '../notification/notification.service.js';
import { CreateDiaryEntryDto } from './dto/create-diary-entry.dto.js';
import { UpdateDiaryEntryDto } from './dto/update-diary-entry.dto.js';

export interface DiaryEntryMetadata {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  semester: number;
  shift: string;
  departmentId: string;
  departmentName: string;
  teacherId: string;
  teacherName: string;
  date: string;
  chapter?: string;
  topicsTaught: string;
  nextClassPlan?: string;
  classNoteUrl?: string;
  classNoteTitle?: string;
  hasExam: boolean;
  examTitle?: string;
  examDate?: string;
  examType?: string;
  examSyllabus?: string;
  createdAt: string;
}

export interface ExamReminder {
  id: string;
  source: 'DIARY' | 'EXAM_SCHEDULE';
  subjectName: string;
  subjectCode: string;
  examTitle: string;
  examType: string;
  examDate: string;
  syllabus?: string;
  teacherName?: string;
  daysRemaining: number;
  isUrgent: boolean; // 2 days or less
  status: 'TODAY' | 'TOMORROW' | 'UPCOMING' | 'PASSED';
}

@Injectable()
export class ClassDiaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Helper: Validate authorized teacher
   */
  private async getAuthorizedTeacher(teacherUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: teacherUserId },
      include: {
        teacherProfile: {
          include: {
            institute: { select: { id: true, name: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user || user.role !== 'TEACHER' || user.deletedAt) {
      throw new NotFoundException('Teacher profile not found');
    }

    if (!user.teacherProfile || user.teacherProfile.deletedAt) {
      throw new NotFoundException('Teacher profile record not found');
    }

    if (user.teacherProfile.approvalStatus !== 'APPROVED') {
      throw new ForbiddenException('Teacher account pending approval');
    }

    return user;
  }

  /**
   * 1. Teacher posts daily class update & diary entry
   */
  async createDiaryEntry(teacherUserId: string, dto: CreateDiaryEntryDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const subject = await this.prisma.subject.findUnique({
      where: { id: dto.subjectId },
      include: { department: true },
    });

    if (!subject || subject.deletedAt) {
      throw new NotFoundException('Selected subject not found');
    }

    if (subject.departmentId !== profile.departmentId) {
      throw new BadRequestException('Selected subject does not belong to your department');
    }

    const effectiveSemester = dto.semester ? Number(dto.semester) : subject.semester;
    const entryId = randomUUID();
    const dateStr = dto.date || new Date().toISOString().split('T')[0];

    const metadata: DiaryEntryMetadata = {
      id: entryId,
      subjectId: subject.id,
      subjectName: subject.name,
      subjectCode: subject.code,
      semester: effectiveSemester,
      shift: profile.shift || 'FIRST_SHIFT',
      departmentId: profile.departmentId!,
      departmentName: profile.department?.name || 'Department',
      teacherId: teacher.id,
      teacherName: teacher.name,
      date: dateStr,
      chapter: dto.chapter?.trim(),
      topicsTaught: dto.topicsTaught.trim(),
      nextClassPlan: dto.nextClassPlan?.trim(),
      classNoteUrl: dto.classNoteUrl?.trim(),
      classNoteTitle: dto.classNoteTitle?.trim() || (dto.classNoteUrl ? 'Lecture Resource' : undefined),
      hasExam: !!dto.hasExam,
      examTitle: dto.examTitle?.trim(),
      examDate: dto.examDate,
      examType: dto.examType || 'CLASS_TEST',
      examSyllabus: dto.examSyllabus?.trim(),
      createdAt: new Date().toISOString(),
    };

    const log = await this.prisma.auditLog.create({
      data: {
        actorId: teacher.id,
        action: 'CLASS_DIARY_ENTRY',
        entityType: 'SUBJECT',
        entityId: subject.id,
        metadata: metadata as any,
      },
    });

    // 2. Dispatch targeted in-app notification to students of this class
    // Categorizes notification by exam announcement, lecture note upload, or diary entry
    try {
      let notifType: 'EXAM_ANNOUNCED' | 'LECTURE_NOTE_ADDED' | 'DIARY_ENTRY_ADDED' = 'DIARY_ENTRY_ADDED';
      let notifTitle = `📖 Class Diary: ${subject.name}`;
      let notifMessage = `${teacher.name} updated the class diary for ${subject.name} (${subject.code}). Today's topic: "${dto.topicsTaught}".`;

      if (dto.hasExam) {
        notifType = 'EXAM_ANNOUNCED';
        notifTitle = `📝 Upcoming Exam: ${dto.examTitle || 'Class Test'}`;
        const examDateFormatted = dto.examDate
          ? new Date(dto.examDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          : 'Soon';
        notifMessage = `${teacher.name} announced "${dto.examTitle}" (${dto.examType || 'Exam'}) for ${subject.name} on ${examDateFormatted}. Syllabus: ${dto.examSyllabus || dto.topicsTaught}. Click to review details.`;
      } else if (dto.classNoteUrl) {
        notifType = 'LECTURE_NOTE_ADDED';
        notifTitle = `📚 Lecture Notes: ${subject.name}`;
        notifMessage = `${teacher.name} uploaded lecture notes "${dto.classNoteTitle || dto.chapter || 'Class Resource'}" for ${subject.name} (${subject.code}). Click to open lecture material.`;
      }

      await this.notificationService.sendTargetedNotification({
        instituteId: profile.instituteId,
        departmentId: profile.departmentId!,
        semester: effectiveSemester,
        shift: profile.shift || 'FIRST_SHIFT',
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        route: '/dashboard/student/diary',
        senderUserId: teacher.id,
        senderName: teacher.name,
        senderRole: 'TEACHER',
        metadata: {
          diaryId: entryId,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code,
          hasExam: !!dto.hasExam,
          examTitle: dto.examTitle,
          classNoteUrl: dto.classNoteUrl,
        },
      });
    } catch {
      // Non-blocking notification dispatch
    }

    return {
      success: true,
      message: 'Class diary entry published successfully! Students of this class will receive instant visibility and alerts.',
      data: {
        ...metadata,
        logId: log.id,
      },
    };
  }

  /**
   * 2. Teacher views diary history
   */
  async getTeacherDiaryEntries(
    teacherUserId: string,
    query: { subjectId?: string; semester?: number },
  ) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);

    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: 'CLASS_DIARY_ENTRY',
        actorId: teacher.id,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    let entries = logs.map((l) => {
      const meta = l.metadata as unknown as DiaryEntryMetadata;
      return {
        logId: l.id,
        ...meta,
      };
    });

    if (query.subjectId) {
      entries = entries.filter((e) => e.subjectId === query.subjectId);
    }
    if (query.semester) {
      entries = entries.filter((e) => e.semester === Number(query.semester));
    }

    return {
      success: true,
      total: entries.length,
      data: entries,
    };
  }

  /**
   * 3. Student views their class diary entries
   * Auto-filtered by student's department, shift, and semester
   */
  async getStudentDiaryEntries(studentUserId: string, requestedSemester?: number) {
    const student = await this.prisma.user.findUnique({
      where: { id: studentUserId },
      include: { studentProfile: true },
    });

    if (!student || !student.studentProfile || student.studentProfile.deletedAt) {
      throw new NotFoundException('Student profile not found');
    }

    const profile = student.studentProfile;
    const activeSemester = requestedSemester ? Number(requestedSemester) : profile.semester;

    const logs = await this.prisma.auditLog.findMany({
      where: {
        action: 'CLASS_DIARY_ENTRY',
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    // Auto filter to student's exact department, shift, and semester
    const studentEntries = logs
      .map((l) => {
        const meta = l.metadata as unknown as DiaryEntryMetadata;
        return {
          logId: l.id,
          ...meta,
        };
      })
      .filter(
        (e) =>
          e.departmentId === profile.departmentId &&
          e.shift === profile.shift &&
          e.semester === activeSemester,
      );

    return {
      success: true,
      currentSemester: profile.semester,
      viewingSemester: activeSemester,
      total: studentEntries.length,
      data: studentEntries,
    };
  }

  /**
   * 4. Smart Upcoming Exam & Class Test Reminders
   * Automatically computes countdown days and urgent alerts for both teachers & students
   */
  async getUpcomingReminders(userId: string, role: string): Promise<{ success: boolean; total: number; reminders: ExamReminder[] }> {
    const now = new Date();
    const reminders: ExamReminder[] = [];

    // Helper to calculate days remaining
    const calcReminder = (
      id: string,
      source: 'DIARY' | 'EXAM_SCHEDULE',
      subjectName: string,
      subjectCode: string,
      examTitle: string,
      examType: string,
      dateStr: string,
      syllabus?: string,
      teacherName?: string,
    ): ExamReminder | null => {
      const examDate = new Date(dateStr);
      if (isNaN(examDate.getTime())) return null;

      const diffMs = examDate.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      // Show exams within next 30 days and up to 1 day after
      if (diffDays < -1 || diffDays > 30) return null;

      let status: 'TODAY' | 'TOMORROW' | 'UPCOMING' | 'PASSED' = 'UPCOMING';
      if (diffDays === 0) status = 'TODAY';
      else if (diffDays === 1) status = 'TOMORROW';
      else if (diffDays < 0) status = 'PASSED';

      return {
        id,
        source,
        subjectName,
        subjectCode,
        examTitle,
        examType,
        examDate: examDate.toISOString(),
        syllabus,
        teacherName,
        daysRemaining: Math.max(0, diffDays),
        isUrgent: diffDays >= 0 && diffDays <= 2,
        status,
      };
    };

    if (role === 'STUDENT') {
      const student = await this.prisma.user.findUnique({
        where: { id: userId },
        include: { studentProfile: true },
      });
      const profile = student?.studentProfile;
      if (!profile) return { success: true, total: 0, reminders: [] };

      // 1. From Diary entries
      const diaryLogs = await this.prisma.auditLog.findMany({
        where: { action: 'CLASS_DIARY_ENTRY' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      for (const log of diaryLogs) {
        const m = log.metadata as unknown as DiaryEntryMetadata;
        if (
          m.hasExam &&
          m.examDate &&
          m.departmentId === profile.departmentId &&
          m.shift === profile.shift &&
          m.semester === profile.semester
        ) {
          const rem = calcReminder(
            m.id,
            'DIARY',
            m.subjectName,
            m.subjectCode,
            m.examTitle || 'Upcoming Class Test',
            m.examType || 'CLASS_TEST',
            m.examDate,
            m.examSyllabus,
            m.teacherName,
          );
          if (rem) reminders.push(rem);
        }
      }

      // 2. From Exam schedules
      if (profile.departmentId && profile.semester) {
        const exams = await this.prisma.exam.findMany({
          where: {
            departmentId: profile.departmentId,
            semester: profile.semester,
            deletedAt: null,
            examDate: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
          },
          include: {
            subject: { select: { name: true, code: true } },
            teacher: { include: { user: { select: { name: true } } } },
          },
          orderBy: { examDate: 'asc' },
        });

        for (const ex of exams) {
          if (ex.examDate) {
            const rem = calcReminder(
              ex.id,
              'EXAM_SCHEDULE',
              ex.subject.name,
              ex.subject.code,
              ex.name,
              ex.examType,
              ex.examDate.toISOString(),
              undefined,
              ex.teacher?.user?.name,
            );
            if (rem) reminders.push(rem);
          }
        }
      }
    } else if (role === 'TEACHER') {
      const teacher = await this.prisma.user.findUnique({
        where: { id: userId },
        include: { teacherProfile: true },
      });
      const profile = teacher?.teacherProfile;
      if (!profile) return { success: true, total: 0, reminders: [] };

      const diaryLogs = await this.prisma.auditLog.findMany({
        where: { action: 'CLASS_DIARY_ENTRY', actorId: userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      for (const log of diaryLogs) {
        const m = log.metadata as unknown as DiaryEntryMetadata;
        if (m.hasExam && m.examDate) {
          const rem = calcReminder(
            m.id,
            'DIARY',
            m.subjectName,
            m.subjectCode,
            m.examTitle || 'Class Test',
            m.examType || 'CLASS_TEST',
            m.examDate,
            m.examSyllabus,
            teacher.name,
          );
          if (rem) reminders.push(rem);
        }
      }
    }

    // Sort by daysRemaining ascending (urgent first)
    reminders.sort((a, b) => a.daysRemaining - b.daysRemaining);

    return {
      success: true,
      total: reminders.length,
      reminders,
    };
  }

  /**
   * Helper: Find diary log by logId or metadata.id
   */
  private async findDiaryLog(teacherUserId: string, logIdOrEntryId: string) {
    let log = await this.prisma.auditLog.findUnique({
      where: { id: logIdOrEntryId },
    });

    if (!log) {
      const allTeacherLogs = await this.prisma.auditLog.findMany({
        where: { action: 'CLASS_DIARY_ENTRY', actorId: teacherUserId },
      });
      log = allTeacherLogs.find((l) => (l.metadata as any)?.id === logIdOrEntryId) || null;
    }

    if (!log || log.action !== 'CLASS_DIARY_ENTRY') {
      throw new NotFoundException('Class diary entry not found');
    }

    if (log.actorId !== teacherUserId) {
      throw new ForbiddenException('You can only manage your own diary entries');
    }

    return log;
  }

  /**
   * 5. Teacher updates existing diary entry
   */
  async updateDiaryEntry(
    teacherUserId: string,
    logIdOrEntryId: string,
    dto: UpdateDiaryEntryDto,
  ) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;
    const log = await this.findDiaryLog(teacher.id, logIdOrEntryId);

    const prevMeta = log.metadata as unknown as DiaryEntryMetadata;

    let targetSubject = null;
    if (dto.subjectId && dto.subjectId !== prevMeta.subjectId) {
      targetSubject = await this.prisma.subject.findUnique({
        where: { id: dto.subjectId },
        include: { department: true },
      });
      if (!targetSubject || targetSubject.deletedAt) {
        throw new NotFoundException('Selected subject not found');
      }
      if (targetSubject.departmentId !== profile.departmentId) {
        throw new BadRequestException('Selected subject does not belong to your department');
      }
    }

    const updatedMetadata: DiaryEntryMetadata = {
      ...prevMeta,
      subjectId: targetSubject ? targetSubject.id : (dto.subjectId || prevMeta.subjectId),
      subjectName: targetSubject ? targetSubject.name : prevMeta.subjectName,
      subjectCode: targetSubject ? targetSubject.code : prevMeta.subjectCode,
      semester: dto.semester !== undefined ? Number(dto.semester) : prevMeta.semester,
      date: dto.date || prevMeta.date,
      chapter: dto.chapter !== undefined ? dto.chapter.trim() : prevMeta.chapter,
      topicsTaught: dto.topicsTaught !== undefined ? dto.topicsTaught.trim() : prevMeta.topicsTaught,
      nextClassPlan: dto.nextClassPlan !== undefined ? dto.nextClassPlan.trim() : prevMeta.nextClassPlan,
      classNoteUrl: dto.classNoteUrl !== undefined ? dto.classNoteUrl.trim() : prevMeta.classNoteUrl,
      classNoteTitle: dto.classNoteTitle !== undefined ? dto.classNoteTitle.trim() : prevMeta.classNoteTitle,
      hasExam: dto.hasExam !== undefined ? !!dto.hasExam : prevMeta.hasExam,
      examTitle: dto.examTitle !== undefined ? dto.examTitle.trim() : prevMeta.examTitle,
      examDate: dto.examDate !== undefined ? dto.examDate : prevMeta.examDate,
      examType: dto.examType !== undefined ? dto.examType : prevMeta.examType,
      examSyllabus: dto.examSyllabus !== undefined ? dto.examSyllabus.trim() : prevMeta.examSyllabus,
    };

    const updatedLog = await this.prisma.auditLog.update({
      where: { id: log.id },
      data: {
        entityId: updatedMetadata.subjectId,
        metadata: updatedMetadata as any,
      },
    });

    return {
      success: true,
      message: 'Class diary entry updated successfully.',
      data: {
        ...updatedMetadata,
        logId: updatedLog.id,
      },
    };
  }

  /**
   * 6. Delete diary entry
   */
  async deleteDiaryEntry(teacherUserId: string, logIdOrEntryId: string) {
    const log = await this.findDiaryLog(teacherUserId, logIdOrEntryId);

    await this.prisma.auditLog.delete({
      where: { id: log.id },
    });

    return {
      success: true,
      message: 'Diary entry deleted successfully',
    };
  }
}