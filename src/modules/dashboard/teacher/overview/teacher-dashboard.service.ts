import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { QueryTeacherStudentsDto } from './dto/query-teacher-students.dto.js';

@Injectable()
export class TeacherDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolve and validate authoritative Teacher Profile from server-side context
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
        'Teacher account is pending administrator approval. Academic access is restricted.',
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
   * Teacher Dashboard Overview:
   * Returns teacher profile, authoritative scope, and operational metrics.
   * `totalStudents` counts unique, active students within the Teacher's
   * authorized [instituteId, departmentId, shift] scope.
   */
  async getOverview(teacherUserId: string) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    // 1. Authoritative DB query for totalStudents within teacher's scope
    const totalStudents = await this.prisma.studentProfile.count({
      where: {
        instituteId: profile.instituteId,
        departmentId: profile.departmentId,
        shift: profile.shift as any,
        deletedAt: null,
        user: {
          status: { in: ['ACTIVE', 'PENDING'] },
          deletedAt: null,
        },
      },
    });

    // 2. Class assignments & evaluations
    // In current phase (prior to Class/Routine & Assignment schema modules),
    // these are isolated strictly to teacher's assignments (0 / empty)
    const assignedClasses = 0;
    const todaysClasses: any[] = [];
    const upcomingClasses: any[] = [];
    const pendingAssignmentEvaluations = 0;

    const pendingTasks = {
      pendingEvaluations: pendingAssignmentEvaluations,
      pendingAttendanceCount: 0,
      hasPendingProfileApproval: profile.approvalStatus !== 'APPROVED',
    };

    return {
      success: true,
      data: {
        profile: {
          id: profile.id,
          userId: teacher.id,
          name: teacher.name,
          email: teacher.email,
          phone: teacher.phone,
          avatarUrl: teacher.avatarUrl,
          designation: profile.designation,
          qualification: profile.qualification,
          bio: profile.bio,
          approvalStatus: profile.approvalStatus,
          shift: profile.shift,
          institute: profile.institute,
          department: profile.department,
        },
        scope: {
          instituteId: profile.instituteId,
          instituteName: profile.institute?.name,
          departmentId: profile.departmentId,
          departmentName: profile.department?.name,
          shift: profile.shift,
        },
        overview: {
          totalStudents,
          assignedClasses,
          todaysClasses,
          upcomingClasses,
          pendingAssignmentEvaluations,
          pendingTasks,
        },
      },
    };
  }

  /**
   * Teacher Student Directory:
   * Returns paginated students strictly scoped within the Teacher's authorized
   * institution, department, and permitted shift.
   */
  async getStudents(teacherUserId: string, query: QueryTeacherStudentsDto) {
    const teacher = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacher.teacherProfile!;

    // 1. Validate shift filter: Never allow expanding beyond teacher's authorized shift
    const requestedShift = query.shift || (query.shiftId as any);
    if (requestedShift && requestedShift !== profile.shift) {
      throw new ForbiddenException(
        `Access denied: You are only authorized to view students in '${profile.shift}'.`,
      );
    }

    // 2. Validate semester filter
    let targetSemester: number | undefined = query.semester;
    if (!targetSemester && query.semesterId) {
      const parsed = parseInt(query.semesterId, 10);
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 8) {
        targetSemester = parsed;
      } else {
        throw new BadRequestException('semesterId must be a valid semester number between 1 and 8');
      }
    }

    // 3. Validate subject filter if provided
    if (query.subjectId) {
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

      if (targetSemester && targetSemester !== subject.semester) {
        throw new BadRequestException(
          `Subject '${subject.name}' belongs to semester ${subject.semester}, but semester ${targetSemester} was requested.`,
        );
      }

      targetSemester = subject.semester;
    }

    // 4. Pagination
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const search = query.search?.trim();

    // 5. Database-level WHERE clause enforcing strict teacher boundary
    const where: Prisma.StudentProfileWhereInput = {
      deletedAt: null,
      instituteId: profile.instituteId,
      departmentId: profile.departmentId,
      shift: profile.shift as any,
      user: {
        status: { in: ['ACTIVE', 'PENDING'] },
        deletedAt: null,
      },
      ...(targetSemester && { semester: targetSemester }),
      ...(search && {
        OR: [
          { rollNo: { contains: search, mode: 'insensitive' } },
          { registrationNo: { contains: search, mode: 'insensitive' } },
          { user: { name: { contains: search, mode: 'insensitive' } } },
          { user: { phone: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [total, students] = await Promise.all([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ semester: 'asc' }, { rollNo: 'asc' }],
        select: {
          id: true,
          rollNo: true,
          registrationNo: true,
          semester: true,
          shift: true,
          session: true,
          gender: true,
          bloodGroup: true,
          guardianName: true,
          guardianPhone: true,
          address: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              avatarUrl: true,
              status: true,
            },
          },
          department: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          institute: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      }),
    ]);

    return {
      success: true,
      data: students,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        scope: {
          instituteId: profile.instituteId,
          departmentId: profile.departmentId,
          shift: profile.shift,
        },
      },
    };
  }

  /**
   * Filter Subjects by Semester for Teacher's Department
   */
  async getSubjects(
    teacherUserId: string,
    query: { semester?: number; search?: string },
  ) {
    const teacherUser = await this.getAuthorizedTeacher(teacherUserId);
    const profile = teacherUser.teacherProfile!;

    const semester = query.semester ? Number(query.semester) : undefined;
    const search = query.search?.trim();

    const where: Prisma.SubjectWhereInput = {
      departmentId: profile.departmentId!,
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
        id: profile.department!.id,
        name: profile.department!.name,
        code: profile.department!.code,
      },
      semester: semester || null,
      total: subjects.length,
      data: subjects,
    };
  }
}
