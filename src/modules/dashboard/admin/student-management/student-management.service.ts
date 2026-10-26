import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { QueryAdminStudentsDto } from './dto/query-admin-students.dto.js';

@Injectable()
export class StudentManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adminPolicy: AdminPolicy,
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

    const where: any = {
      role: 'STUDENT',
      deletedAt: null,
      ...(query.status && { status: query.status as any }),
      studentProfile: {
        deletedAt: null,
        ...(targetInstitute && { instituteId: targetInstitute }),
        ...(query.departmentId && { departmentId: query.departmentId }),
        ...(query.semester && { semester: query.semester }),
        ...(query.shift && { shift: query.shift as any }),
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
}
