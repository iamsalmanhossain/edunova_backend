import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserService } from '../../../user/user.service.js';
import { UpdateUserProfileDto } from '../../../user/dto/update-user-profile.dto.js';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { QueryAdminStudentsDto } from './dto/query-admin-students.dto.js';

@Injectable()
export class StudentManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly adminPolicy: AdminPolicy,
    private readonly userService: UserService,
  ) {}

  /**
   * Retrieves all students with status, department, semester, shift, session, and pagination filters
   */
  async getAllStudents(adminUser: AuthenticatedUserContext, query: QueryAdminStudentsDto) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to view students directory');
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const targetInstitute =
      adminUser.role === 'SUPER_ADMIN' ? query.instituteId : adminUser.instituteId;

    let targetSemester = query.semester;
    let targetDept = query.departmentId;

    if (query.subjectId) {
      const subject = await this.prisma.subject.findUnique({
        where: { id: query.subjectId },
      });
      if (!subject || subject.deletedAt) {
        throw new NotFoundException('Selected subject not found');
      }
      if (targetDept && subject.departmentId !== targetDept) {
        throw new BadRequestException('Selected subject does not belong to the specified department');
      }
      if (targetSemester && targetSemester !== subject.semester) {
        throw new BadRequestException(
          `Subject '${subject.name}' belongs to semester ${subject.semester}, but semester ${targetSemester} was requested.`,
        );
      }
      targetSemester = subject.semester;
      targetDept = subject.departmentId;
    }

    const normalizedShift =
      query.shift === ('FIRST' as any) || query.shift === ('FIRST_SHIFT' as any)
        ? 'FIRST_SHIFT'
        : query.shift === ('SECOND' as any) || query.shift === ('SECOND_SHIFT' as any)
          ? 'SECOND_SHIFT'
          : query.shift;

    const where: any = {
      role: 'STUDENT',
      deletedAt: null,
      ...(query.status && { status: query.status as any }),
      studentProfile: {
        deletedAt: null,
        ...(targetInstitute && { instituteId: targetInstitute }),
        ...(targetDept && { departmentId: targetDept }),
        ...(targetSemester && { semester: targetSemester }),
        ...(normalizedShift && { shift: normalizedShift as any }),
        ...(query.session && { session: { contains: query.session, mode: 'insensitive' } }),
        ...(query.rollNo && { rollNo: { contains: query.rollNo, mode: 'insensitive' } }),
      },
    };

    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { studentProfile: { rollNo: { contains: search, mode: 'insensitive' } } },
        { studentProfile: { registrationNo: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          avatarUrl: true,
          status: true,
          createdAt: true,
          emailVerifiedAt: true,
          studentProfile: {
            include: {
              institute: { select: { id: true, name: true, code: true } },
              department: { select: { id: true, name: true, code: true } },
            },
          },
        },
      }),
    ]);

    return {
      success: true,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      data: items,
    };
  }

  /**
   * Retrieves single student details by user ID or studentProfile ID
   */
  async getStudentById(adminUser: AuthenticatedUserContext, id: string) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to view students');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { studentProfile: { id } }],
        role: 'STUDENT',
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
        status: true,
        createdAt: true,
        emailVerifiedAt: true,
        studentProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Student not found');
    }

    if (adminUser.role === 'ADMIN' && user.studentProfile?.instituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only view students from your own institute');
    }

    return {
      success: true,
      data: user,
    };
  }

  /**
   * Admin updates a student profile by ID
   */
  async updateStudentById(
    adminUser: AuthenticatedUserContext,
    id: string,
    dto: UpdateUserProfileDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to manage students');
    }

    const targetUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { studentProfile: { id } }],
        role: 'STUDENT',
        deletedAt: null,
      },
      include: { studentProfile: true },
    });

    if (!targetUser) {
      throw new NotFoundException('Student not found');
    }

    if (adminUser.role === 'ADMIN' && targetUser.studentProfile?.instituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only update students from your own institute');
    }

    return this.userService.updateProfile(targetUser.id, dto, ipAddress, userAgent);
  }

  /**
   * Soft deletes a student and associated profile, revokes sessions, logs audit event
   */
  async deleteStudent(
    adminUser: AuthenticatedUserContext,
    id: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to delete students');
    }

    // Find student by user ID or studentProfile ID
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { studentProfile: { id } }],
        role: 'STUDENT',
        deletedAt: null,
      },
      include: {
        studentProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user || !user.studentProfile) {
      throw new NotFoundException(`Student with ID '${id}' not found or already deleted`);
    }

    if (!this.adminPolicy.manageUsers(adminUser, user.studentProfile.instituteId)) {
      throw new ForbiddenException('You can only delete students from your own institute');
    }

    const now = new Date();

    // Soft delete transaction
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          deletedAt: now,
          status: 'DEACTIVATED',
        },
      }),
      this.prisma.studentProfile.update({
        where: { id: user.studentProfile.id },
        data: {
          deletedAt: now,
        },
      }),
      this.prisma.authSession.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    await this.auditService.logEvent({
      actorId: adminUser.id,
      action: 'STUDENT_SOFT_DELETED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
      metadata: {
        studentName: user.name,
        studentEmail: user.email,
        studentProfileId: user.studentProfile.id,
        rollNo: user.studentProfile.rollNo,
        instituteCode: user.studentProfile.institute?.code,
        instituteId: user.studentProfile.instituteId,
      },
    });

    return {
      success: true,
      message: `Student '${user.name}' has been soft deleted successfully`,
    };
  }

}
