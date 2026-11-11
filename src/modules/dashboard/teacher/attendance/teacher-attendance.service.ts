import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { GetAttendanceStudentsDto } from './dto/get-attendance-students.dto.js';
import { CreateAttendanceSessionDto } from './dto/create-attendance-session.dto.js';
import { QueryAttendanceHistoryDto } from './dto/query-attendance-history.dto.js';
import { PreEnrollStudentsDto } from './dto/pre-enroll-students.dto.js';
import {
  type AttendanceRegisterData,
  type AttendanceRegisterSessionInfo,
  type AttendanceRegisterStudent,
  generateAttendanceRegisterExcel,
  generateAttendanceRegisterPdf,
} from './utils/attendance-register-generator.util.js';

@Injectable()
export class TeacherAttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Derive and validate authoritative Teacher Profile from server-side context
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
        'Teacher account is pending administrator approval. Attendance access is restricted.',
      );
    }

    if (!user.teacherProfile.departmentId || !user.teacherProfile.shift) {
      throw new BadRequestException(
        'Teacher profile has not been assigned to a department or shift',
      );
    }

    return user;
  }

  /**
   * 1. Simple Attendance Selection:
   * Teacher only selects semester & subjectId.
   * Backend automatically derives Institute, Department, Shift, and returns eligible students.
   */
  async getEligibleStudents(teacherUserId: string, query: GetAttendanceStudentsDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    // 1. Validate subject exists and belongs to Teacher's department
    const subject = await this.prisma.subject.findUnique({
      where: { id: query.subjectId },
    });

    if (!subject || subject.deletedAt) {
      throw new NotFoundException('Selected subject not found');
    }

    if (subject.departmentId !== profile.departmentId) {
      throw new BadRequestException(
        'Selected subject does not belong to your authorized department',
      );
    }

    // 2. Validate semester
    let targetSemester = query.semester;
    if (!targetSemester && query.semesterId) {
      const parsed = parseInt(query.semesterId, 10);
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 8) {
        targetSemester = parsed;
      }
    }

    // Auto-harmonize semester with the subject's authoritative semester
    if (targetSemester && targetSemester !== subject.semester) {
      targetSemester = subject.semester;
    }

    const effectiveSemester = subject.semester;

    // 3. Database query strictly scoped to Teacher's Institute, Department, Shift, and Semester
    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: profile.instituteId,
        departmentId: profile.departmentId,
        shift: profile.shift as any,
        semester: effectiveSemester,
        deletedAt: null,
        user: {
          status: { in: ['ACTIVE', 'PENDING'] },
          deletedAt: null,
        },
      },
      orderBy: { rollNo: 'asc' },
      select: {
        id: true, // studentProfileId
        userId: true,
        instituteId: true,
        departmentId: true,
        rollNo: true,
        registrationNo: true,
        semester: true,
        shift: true,
        session: true,
        isClaimed: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
      },
    });

    return {
      success: true,
      data: {
        subject: {
          id: subject.id,
          name: subject.name,
          code: subject.code,
          semester: subject.semester,
        },
        scope: {
          instituteId: profile.instituteId,
          instituteName: profile.institute?.name,
          departmentId: profile.departmentId,
          departmentName: profile.department?.name,
          shift: profile.shift,
          semester: effectiveSemester,
        },
        totalStudents: students.length,
        students,
      },
    };
  }

  /**
   * 2. Submit Attendance Session:
   * Saves finalized attendance session with Present/Absent records.
   * Prevents duplicate finalized sessions on the same date and verifies all student IDs.
   */
  async createSession(teacherUserId: string, dto: CreateAttendanceSessionDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    // 1. Validate Subject
    const subject = await this.prisma.subject.findUnique({
      where: { id: dto.subjectId },
    });

    if (!subject || subject.deletedAt) {
      throw new NotFoundException('Selected subject not found');
    }

    if (subject.departmentId !== profile.departmentId) {
      throw new BadRequestException(
        'Selected subject does not belong to your authorized department',
      );
    }

    // Auto-harmonize session semester with authoritative subject semester
    if (dto.semester !== subject.semester) {
      dto.semester = subject.semester;
    }

    // 2. Validate Session Date (normalize to YYYY-MM-DD Date)
    const sessionDate = new Date(dto.date);
    if (isNaN(sessionDate.getTime())) {
      throw new BadRequestException('Invalid date provided');
    }

    const sessionType = dto.type === 'LAB' ? 'PRACTICAL' : (dto.type || 'THEORY');

    // 3. Check for existing finalized session for same department, subject, semester, shift, date, and type
    const existingSession = await this.prisma.attendanceSession.findFirst({
      where: {
        departmentId: profile.departmentId!,
        subjectId: dto.subjectId,
        semester: dto.semester,
        shift: profile.shift as any,
        date: sessionDate,
        type: sessionType as any,
        deletedAt: null,
      },
    });

    if (existingSession) {
      const typeLabel = sessionType === 'PRACTICAL' ? 'Practical (ব্যবহারিক)' : 'Theory (তত্ত্বীয়)';
      const formattedDate = dto.date.split('T')[0];
      throw new ConflictException(
        `এই তারিখে (${formattedDate}) '${subject.name}' বিষয়ের ${typeLabel} উপস্থিতি ইতিমধ্যে গ্রহণ করা হয়েছে। একই তারিখে একই বিষয়ের পুনরাবৃত্ত উপস্থিতি গ্রহণযোগ্য নয়।`,
      );
    }

    // 4. Verify all student IDs belong to Teacher's authorized scope
    const eligibleStudents = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: profile.instituteId,
        departmentId: profile.departmentId,
        shift: profile.shift as any,
        semester: dto.semester,
        deletedAt: null,
        user: { status: { in: ['ACTIVE', 'PENDING'] }, deletedAt: null },
      },
      select: { id: true },
    });

    const eligibleSet = new Set(eligibleStudents.map((s) => s.id));
    const submittedIds = new Set<string>();

    for (const rec of dto.records) {
      if (!eligibleSet.has(rec.studentId)) {
        throw new BadRequestException(
          `Student ID '${rec.studentId}' is not an eligible active student in this department, semester, and shift scope.`,
        );
      }
      if (submittedIds.has(rec.studentId)) {
        throw new BadRequestException(
          `Duplicate attendance entry found for student ID '${rec.studentId}'`,
        );
      }
      if (rec.status !== 'PRESENT' && rec.status !== 'ABSENT') {
        throw new BadRequestException(
          `Invalid attendance status '${rec.status}'. Only PRESENT and ABSENT are permitted.`,
        );
      }
      submittedIds.add(rec.studentId);
    }

    // 5. Atomic transaction to create session and all records
    let session;
    try {
      session = await this.prisma.$transaction(async (tx) => {
        const createdSession = await tx.attendanceSession.create({
          data: {
            instituteId: profile.instituteId,
            departmentId: profile.departmentId!,
            teacherId: profile.id,
            subjectId: dto.subjectId,
            semester: dto.semester,
            shift: profile.shift as any,
            type: sessionType as any,
            date: sessionDate,
            status: 'FINALIZED',
            remarks: dto.remarks?.trim() || null,
          },
        });

        const targetSessionId = createdSession.id;

        await tx.attendanceRecord.createMany({
          data: dto.records.map((r) => ({
            sessionId: targetSessionId,
            studentId: r.studentId,
            status: r.status as any,
            remarks: r.remarks?.trim() || null,
          })),
        });

        return tx.attendanceSession.findUnique({
          where: { id: targetSessionId },
          include: {
            subject: { select: { id: true, name: true, code: true, semester: true } },
            _count: { select: { records: true } },
          },
        });
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        const typeLabel = sessionType === 'PRACTICAL' ? 'Practical (ব্যবহারিক)' : 'Theory (তত্ত্বীয়)';
        const formattedDate = dto.date.split('T')[0];
        throw new ConflictException(
          `এই তারিখে (${formattedDate}) '${subject.name}' বিষয়ের ${typeLabel} উপস্থিতি ইতিমধ্যে গ্রহণ করা হয়েছে। একই তারিখে একই বিষয়ের পুনরাবৃত্ত উপস্থিতি গ্রহণযোগ্য নয়।`,
        );
      }
      throw err;
    }

    const presentCount = dto.records.filter((r) => r.status === 'PRESENT').length;
    const absentCount = dto.records.filter((r) => r.status === 'ABSENT').length;

    return {
      success: true,
      message: 'Attendance session submitted successfully',
      data: {
        session,
        summary: {
          totalSubmitted: dto.records.length,
          presentCount,
          absentCount,
          attendanceRate:
            dto.records.length > 0
              ? Math.round((presentCount / dto.records.length) * 1000) / 10
              : 0,
        },
      },
    };
  }

  /**
   * 3. View Attendance Sessions History (Teacher):
   * Retrieves past attendance sessions conducted within Teacher's authorized scope.
   */
  async getSessionsHistory(teacherUserId: string, query: QueryAttendanceHistoryDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceSessionWhereInput = {
      instituteId: profile.instituteId,
      departmentId: profile.departmentId!,
      shift: profile.shift as any,
      deletedAt: null,
      status: 'FINALIZED',
      ...(query.subjectId && { subjectId: query.subjectId }),
      ...(query.semester && { semester: query.semester }),
      ...(query.type && {
        type: (query.type === 'LAB' ? 'PRACTICAL' : query.type) as any,
      }),
      ...(query.startDate && { date: { gte: new Date(query.startDate) } }),
      ...(query.endDate && { date: { lte: new Date(query.endDate) } }),
    };

    const [total, sessions] = await Promise.all([
      this.prisma.attendanceSession.count({ where }),
      this.prisma.attendanceSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        include: {
          subject: { select: { id: true, name: true, code: true, semester: true } },
          teacher: {
            select: {
              id: true,
              designation: true,
              user: { select: { id: true, name: true } },
            },
          },
          _count: { select: { records: true } },
        },
      }),
    ]);

    return {
      success: true,
      data: sessions,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 4. View a Single Attendance Session Details (Teacher):
   */
  async getSessionById(teacherUserId: string, sessionId: string) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const session = await this.prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: {
        subject: { select: { id: true, name: true, code: true, semester: true } },
        teacher: {
          select: {
            id: true,
            designation: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
        records: {
          orderBy: { student: { rollNo: 'asc' } },
          select: {
            id: true,
            status: true,
            remarks: true,
            student: {
              select: {
                id: true,
                rollNo: true,
                registrationNo: true,
                semester: true,
                shift: true,
                user: { select: { id: true, name: true, email: true, phone: true } },
              },
            },
          },
        },
      },
    });

    if (!session || session.deletedAt) {
      throw new NotFoundException('Attendance session not found');
    }

    if (
      session.instituteId !== profile.instituteId ||
      session.departmentId !== profile.departmentId ||
      session.shift !== profile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to view attendance sessions from another department or shift',
      );
    }

    const presentCount = session.records.filter((r) => r.status === 'PRESENT').length;
    const absentCount = session.records.filter((r) => r.status === 'ABSENT').length;

    return {
      success: true,
      data: {
        session,
        summary: {
          total: session.records.length,
          presentCount,
          absentCount,
          attendanceRate:
            session.records.length > 0
              ? Math.round((presentCount / session.records.length) * 1000) / 10
              : 0,
        },
      },
    };
  }

  /**
   * Update an existing Attendance Session (e.g. modify student presence/absence)
   */
  async updateSession(
    teacherUserId: string,
    sessionId: string,
    dto: { remarks?: string; records: { studentId: string; status: 'PRESENT' | 'ABSENT'; remarks?: string }[] },
  ) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const session = await this.prisma.attendanceSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.deletedAt) {
      throw new NotFoundException('Attendance session not found');
    }

    if (
      session.instituteId !== profile.instituteId ||
      session.departmentId !== profile.departmentId ||
      session.shift !== profile.shift
    ) {
      throw new ForbiddenException(
        'You are not authorized to update attendance for this session',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.remarks !== undefined) {
        await tx.attendanceSession.update({
          where: { id: sessionId },
          data: { remarks: dto.remarks?.trim() || null },
        });
      }

      if (dto.records && dto.records.length > 0) {
        for (const rec of dto.records) {
          const existingRec = await tx.attendanceRecord.findFirst({
            where: { sessionId, studentId: rec.studentId },
          });

          if (existingRec) {
            await tx.attendanceRecord.update({
              where: { id: existingRec.id },
              data: {
                status: rec.status as any,
                remarks: rec.remarks !== undefined ? rec.remarks?.trim() || null : undefined,
              },
            });
          } else {
            await tx.attendanceRecord.create({
              data: {
                sessionId,
                studentId: rec.studentId,
                status: rec.status as any,
                remarks: rec.remarks?.trim() || null,
              },
            });
          }
        }
      }

      return this.getSessionById(teacherUserId, sessionId);
    });
  }

  /**
   * 5. Teacher Attendance Overview / Stats:
   * Aggregates subject-wise attendance statistics for classes in Teacher's scope.
   */
  async getTeacherStats(teacherUserId: string) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const subjects = await this.prisma.subject.findMany({
      where: { departmentId: profile.departmentId!, deletedAt: null },
      orderBy: { semester: 'asc' },
    });

    const subjectStats = await Promise.all(
      subjects.map(async (subj) => {
        const sessions = await this.prisma.attendanceSession.findMany({
          where: {
            departmentId: profile.departmentId!,
            shift: profile.shift as any,
            subjectId: subj.id,
            status: 'FINALIZED',
            deletedAt: null,
          },
          select: { id: true },
        });

        const sessionIds = sessions.map((s) => s.id);
        const totalSessions = sessionIds.length;

        let totalRecords = 0;
        let totalPresent = 0;

        if (totalSessions > 0) {
          totalRecords = await this.prisma.attendanceRecord.count({
            where: { sessionId: { in: sessionIds } },
          });
          totalPresent = await this.prisma.attendanceRecord.count({
            where: { sessionId: { in: sessionIds }, status: 'PRESENT' },
          });
        }

        const theorySessionsHeld = await this.prisma.attendanceSession.count({
          where: {
            departmentId: profile.departmentId!,
            shift: profile.shift as any,
            subjectId: subj.id,
            type: 'THEORY',
            status: 'FINALIZED',
            deletedAt: null,
          },
        });

        const practicalSessionsHeld = await this.prisma.attendanceSession.count({
          where: {
            departmentId: profile.departmentId!,
            shift: profile.shift as any,
            subjectId: subj.id,
            type: 'PRACTICAL',
            status: 'FINALIZED',
            deletedAt: null,
          },
        });

        return {
          subjectId: subj.id,
          subjectName: subj.name,
          subjectCode: subj.code,
          semester: subj.semester,
          theorySessionsHeld,
          practicalSessionsHeld,
          totalSessionsHeld: totalSessions,
          averageAttendanceRate:
            totalRecords > 0
              ? Math.round((totalPresent / totalRecords) * 1000) / 10
              : 0,
        };
      }),
    );

    return {
      success: true,
      data: {
        scope: {
          instituteId: profile.instituteId,
          departmentId: profile.departmentId,
          shift: profile.shift,
        },
        subjects: subjectStats,
      },
    };
  }

  /**
   * Pre-enroll / Add students (single or bulk) to teacher's department, shift, semester.
   * Enables taking attendance for students before they register their online accounts.
   */
  async preEnrollStudents(teacherUserId: string, dto: PreEnrollStudentsDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const rollSet = new Set<string>();
    for (const st of dto.students) {
      const roll = st.rollNo.trim();
      if (rollSet.has(roll)) {
        throw new BadRequestException(
          `Duplicate roll number '${roll}' found in submitted student list.`,
        );
      }
      rollSet.add(roll);
    }

    // Verify rolls do not already exist in this department & shift
    const existing = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: profile.instituteId,
        departmentId: profile.departmentId!,
        shift: profile.shift as any,
        rollNo: { in: Array.from(rollSet) },
        deletedAt: null,
      },
      select: { rollNo: true },
    });

    if (existing.length > 0) {
      const existingRolls = existing.map((e) => e.rollNo).join(', ');
      throw new ConflictException(
        `Students with roll number(s) ${existingRolls} already exist in your department and shift.`,
      );
    }

    const dummyHash = '$argon2id$v=19$m=65536,t=3,p=4$unclaimed_dummy_password_hash$edunova';

    const createdList = await this.prisma.$transaction(async (tx) => {
      const results = [];
      for (const st of dto.students) {
        const roll = st.rollNo.trim();
        const placeholderEmail = `unclaimed_${profile.departmentId!.slice(0, 6)}_${profile.shift}_${roll}_${Date.now()}@edunova.local`;

        const user = await tx.user.create({
          data: {
            name: st.name.trim(),
            email: placeholderEmail,
            phone: st.phone?.trim() || null,
            password: dummyHash,
            role: 'STUDENT',
            status: 'PENDING',
          },
        });

        const studentProfile = await tx.studentProfile.create({
          data: {
            userId: user.id,
            instituteId: profile.instituteId,
            departmentId: profile.departmentId!,
            shift: profile.shift as any,
            semester: dto.semester,
            rollNo: roll,
            registrationNo: st.registrationNo?.trim() || null,
            session: dto.session?.trim() || null,
            gender: st.gender as any,
            guardianName: st.guardianName?.trim() || null,
            guardianPhone: st.guardianPhone?.trim() || null,
            isClaimed: false,
          },
          select: {
            id: true,
            rollNo: true,
            registrationNo: true,
            semester: true,
            shift: true,
            session: true,
            isClaimed: true,
            user: { select: { id: true, name: true } },
          },
        });

        results.push(studentProfile);
      }
      return results;
    });

    return {
      success: true,
      message: `Successfully pre-enrolled ${createdList.length} student(s). They can now be marked in attendance and can claim their account later.`,
      data: {
        totalEnrolled: createdList.length,
        department: profile.department?.name,
        shift: profile.shift,
        semester: dto.semester,
        students: createdList,
      },
    };
  }

  /**
   * Fetch complete multi-date Attendance Register matrix
   */
  async getAttendanceRegisterData(
    teacherUserId: string,
    query: { subjectId: string; semester?: number; startDate?: string; endDate?: string },
  ): Promise<AttendanceRegisterData> {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    const subject = await this.prisma.subject.findUnique({
      where: { id: query.subjectId },
      include: { department: true },
    });

    if (!subject || subject.deletedAt) {
      throw new NotFoundException('Selected subject not found');
    }

    if (subject.departmentId !== profile.departmentId) {
      throw new BadRequestException('Selected subject does not belong to your authorized department');
    }

    const effectiveSemester = query.semester ? Number(query.semester) : subject.semester;

    // Date filters
    const dateFilter: Prisma.AttendanceSessionWhereInput = {
      departmentId: profile.departmentId,
      shift: profile.shift as any,
      semester: effectiveSemester,
      subjectId: subject.id,
      status: 'FINALIZED',
      deletedAt: null,
    };

    if (query.startDate || query.endDate) {
      dateFilter.date = {
        ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
        ...(query.endDate ? { lte: new Date(`${query.endDate}T23:59:59.999Z`) } : {}),
      };
    }

    const sessions = await this.prisma.attendanceSession.findMany({
      where: dateFilter,
      orderBy: { date: 'asc' },
      include: {
        records: {
          select: {
            studentId: true,
            status: true,
          },
        },
      },
    });

    const students = await this.prisma.studentProfile.findMany({
      where: {
        departmentId: profile.departmentId,
        shift: profile.shift as any,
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

    const sessionInfoList: AttendanceRegisterSessionInfo[] = sessions.map((s) => ({
      id: s.id,
      dateStr: s.date.toISOString().split('T')[0],
      type: s.type,
    }));

    // Build per-student records
    const studentList: AttendanceRegisterStudent[] = students.map((st) => {
      const statuses: Record<string, string> = {};
      let totalPresent = 0;
      let totalAbsent = 0;

      for (const s of sessions) {
        const record = s.records.find((r) => r.studentId === st.id);
        const status = record?.status || 'ABSENT';
        statuses[s.id] = status;
        statuses[s.date.toISOString().split('T')[0]] = status;

        if (status === 'PRESENT') {
          totalPresent += 1;
        } else if (status === 'ABSENT') {
          totalAbsent += 1;
        }
      }

      const totalHeld = sessions.length;
      const percentage = totalHeld > 0 ? Math.round((totalPresent / totalHeld) * 1000) / 10 : 0;

      return {
        studentId: st.id,
        rollNo: st.rollNo || 'N/A',
        name: st.user?.name || 'Unnamed Student',
        statuses,
        totalPresent,
        totalAbsent,
        percentage,
      };
    });

    return {
      instituteName: profile.institute?.name || 'Edunova Institute',
      departmentName: profile.department?.name || 'Department',
      subjectName: subject.name,
      subjectCode: subject.code,
      semester: effectiveSemester,
      shift: profile.shift || 'FIRST_SHIFT',
      startDate: query.startDate,
      endDate: query.endDate,
      teacherName: teacher.name,
      sessions: sessionInfoList,
      students: studentList,
      totalHeld: sessions.length,
    };
  }

  async downloadAttendanceRegisterPdf(
    teacherUserId: string,
    query: { subjectId: string; semester?: number; startDate?: string; endDate?: string },
  ) {
    const data = await this.getAttendanceRegisterData(teacherUserId, query);
    const buffer = await generateAttendanceRegisterPdf(data);
    const dateRange = query.startDate && query.endDate ? `_${query.startDate}_to_${query.endDate}` : '';
    const fileName = `Attendance_Register_${data.subjectCode}_Sem${data.semester}${dateRange}.pdf`;
    return { buffer, fileName };
  }

  async downloadAttendanceRegisterExcel(
    teacherUserId: string,
    query: { subjectId: string; semester?: number; startDate?: string; endDate?: string },
  ) {
    const data = await this.getAttendanceRegisterData(teacherUserId, query);
    const buffer = generateAttendanceRegisterExcel(data);
    const dateRange = query.startDate && query.endDate ? `_${query.startDate}_to_${query.endDate}` : '';
    const fileName = `Attendance_Register_${data.subjectCode}_Sem${data.semester}${dateRange}.xlsx`;
    return { buffer, fileName };
  }
}
