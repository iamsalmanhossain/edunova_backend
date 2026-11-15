import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto.js';
import { QueryUsersDto } from './dto/query-users.dto.js';
import { mapTeacherDesignationToRole } from '../institution-staff/institution-staff.service.js';

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Find single user by ID with safe redacted fields
   */
  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        studentProfile: {
          include: {
            institute: {
              select: { id: true, name: true, code: true },
            },
            department: {
              select: { id: true, name: true, code: true },
            },
          },
        },
        teacherProfile: {
          include: {
            institute: {
              select: { id: true, name: true, code: true },
            },
            department: {
              select: { id: true, name: true, code: true },
            },
          },
        },
      },
    });

    if (!user || (user as any).deletedAt) {
      throw new NotFoundException('User not found');
    }

    const { studentProfile, teacherProfile, ...baseUser } = user;

    return {
      success: true,
      data: {
        ...baseUser,
        ...(user.role === 'STUDENT' && studentProfile ? { studentProfile } : {}),
        ...(user.role === 'TEACHER' && teacherProfile ? { teacherProfile } : {}),
      },
    };
  }

  /**
   * Update profile for the authenticated user (and their respective student/teacher profile)
   */
  async updateProfile(
    userId: string,
    dto: UpdateUserProfileDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: true,
        teacherProfile: true,
      },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    // Check phone uniqueness if phone changed
    if (dto.phone && dto.phone !== user.phone) {
      const existingPhone = await this.prisma.user.findFirst({
        where: { phone: dto.phone, id: { not: userId } },
      });
      if (existingPhone) {
        throw new ConflictException('This phone number is already registered to another account');
      }
    }

    if (dto.studentProfile && user.role !== 'STUDENT') {
      throw new BadRequestException('Only students can update student profile data');
    }
    if (dto.teacherProfile && user.role !== 'TEACHER') {
      throw new BadRequestException('Only teachers can update teacher profile data');
    }

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      // 1. Update basic user fields (email is strictly non-updatable)
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.name && { name: dto.name.trim() }),
          ...(dto.phone !== undefined && { phone: dto.phone?.trim() || null }),
          ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl?.trim() || null }),
        },
      });

      // 2. Update Student Profile (ensuring rollNo & registrationNo uniqueness)
      if (dto.studentProfile && user.studentProfile) {
        const sp = dto.studentProfile;

        // Verify uniqueness of rollNo if changed
        if (sp.rollNo && sp.rollNo.trim() !== user.studentProfile.rollNo) {
          const targetDept = sp.departmentId || user.studentProfile.departmentId;
          const targetShift = (sp.shift || user.studentProfile.shift) as any;
          const existingRoll = await tx.studentProfile.findFirst({
            where: {
              instituteId: user.studentProfile.instituteId,
              departmentId: targetDept,
              shift: targetShift,
              rollNo: sp.rollNo.trim(),
              id: { not: user.studentProfile.id },
              deletedAt: null,
            },
          });
          if (existingRoll) {
            throw new ConflictException(
              `Student with roll number '${sp.rollNo}' already exists in this department and shift`,
            );
          }
        }

        // Verify uniqueness of registrationNo if changed
        if (sp.registrationNo && sp.registrationNo.trim() !== user.studentProfile.registrationNo) {
          const existingReg = await tx.studentProfile.findFirst({
            where: {
              registrationNo: sp.registrationNo.trim(),
              id: { not: user.studentProfile.id },
              deletedAt: null,
            },
          });
          if (existingReg) {
            throw new ConflictException(
              `Student with registration number '${sp.registrationNo}' already exists`,
            );
          }
        }

        await tx.studentProfile.update({
          where: { userId },
          data: {
            ...(sp.instituteId !== undefined && { instituteId: sp.instituteId }),
            ...(sp.rollNo !== undefined && { rollNo: sp.rollNo?.trim() || null }),
            ...(sp.registrationNo !== undefined && { registrationNo: sp.registrationNo?.trim() || null }),
            ...(sp.departmentId !== undefined && { departmentId: sp.departmentId }),
            ...(sp.session !== undefined && { session: sp.session?.trim() || null }),
            ...(sp.semester !== undefined && { semester: sp.semester }),
            ...(sp.shift !== undefined && { shift: sp.shift as any }),
            ...(sp.gender !== undefined && { gender: sp.gender as any }),
            ...(sp.dateOfBirth !== undefined && {
              dateOfBirth: sp.dateOfBirth ? new Date(sp.dateOfBirth) : null,
            }),
            ...(sp.bloodGroup !== undefined && { bloodGroup: sp.bloodGroup?.trim() || null }),
            ...(sp.guardianName !== undefined && { guardianName: sp.guardianName?.trim() || null }),
            ...(sp.guardianPhone !== undefined && { guardianPhone: sp.guardianPhone?.trim() || null }),
            ...(sp.address !== undefined && { address: sp.address?.trim() || null }),
          },
        });
      }

      // 3. Update Teacher Profile if caller is a Teacher
      if (dto.teacherProfile && user.teacherProfile) {
        const tp = dto.teacherProfile;
        if (tp.departmentId && tp.departmentId !== user.teacherProfile.departmentId) {
          throw new BadRequestException(
            'Teachers are not permitted to change their department or institution through profile updates. Please contact an administrator.',
          );
        }
        await tx.teacherProfile.update({
          where: { userId },
          data: {
            ...(tp.instituteId !== undefined && { instituteId: tp.instituteId }),
            ...(tp.departmentId !== undefined && { departmentId: tp.departmentId }),
            ...(tp.shift !== undefined && { shift: tp.shift as any }),
            ...(tp.designation !== undefined && { designation: tp.designation?.trim() || null }),
            ...(tp.qualification !== undefined && { qualification: tp.qualification?.trim() || null }),
            ...(tp.gender !== undefined && { gender: tp.gender as any }),
            ...(tp.bloodGroup !== undefined && { bloodGroup: tp.bloodGroup?.trim() || null }),
            ...(tp.dateOfBirth !== undefined && {
              dateOfBirth: tp.dateOfBirth ? new Date(tp.dateOfBirth) : null,
            }),
            ...(tp.dateOfJoining !== undefined && {
              dateOfJoining: tp.dateOfJoining ? new Date(tp.dateOfJoining) : null,
            }),
            ...(tp.bio !== undefined && { bio: tp.bio?.trim() || null }),
          },
        });

        // Sync with InstitutionStaff if staff entry exists
        await tx.institutionStaff.updateMany({
          where: { userId },
          data: {
            ...(dto.name && { name: dto.name.trim() }),
            ...(dto.phone && { phone: dto.phone.trim() }),
            ...(dto.avatarUrl && { avatarUrl: dto.avatarUrl.trim() }),
            ...(tp.shift && { shift: tp.shift as any }),
            ...(tp.designation && {
              designation: tp.designation.trim(),
              role: mapTeacherDesignationToRole(tp.designation),
            }),
          },
        });

      }

      return tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          avatarUrl: true,
          role: true,
          status: true,
          studentProfile: {
            include: {
              department: { select: { id: true, name: true, code: true } },
            },
          },
          teacherProfile: {
            include: {
              department: { select: { id: true, name: true, code: true } },
            },
          },
        },
      });
    });

    await this.auditService.logEvent({
      actorId: userId,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: userId,
      ipAddress,
      userAgent,
      metadata: { role: user.role },
    });

    const { studentProfile, teacherProfile, ...baseUser } = updatedUser!;

    return {
      success: true,
      message: 'Profile updated successfully',
      data: {
        ...baseUser,
        ...(user.role === 'STUDENT' && studentProfile ? { studentProfile } : {}),
        ...(user.role === 'TEACHER' && teacherProfile ? { teacherProfile } : {}),
      },
    };
  }

  /**
   * List students with filtering and pagination
   */
  async listStudents(query: QueryUsersDto, instituteId?: string) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const targetInstitute = instituteId || query.instituteId;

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

    const where: any = {
      role: 'STUDENT',
      deletedAt: null,
      studentProfile: {
        deletedAt: null,
        ...(targetInstitute && { instituteId: targetInstitute }),
        ...(targetDept && { departmentId: targetDept }),
        ...(targetSemester && { semester: targetSemester }),
        ...(query.shift && { shift: query.shift as any }),
        ...(query.rollNo && { rollNo: { contains: query.rollNo, mode: 'insensitive' } }),
      },
    };

    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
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
   * List teachers (approved teachers in institute)
   */
  async listTeachers(query: QueryUsersDto, instituteId?: string) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const targetInstitute = instituteId || query.instituteId;

    const where: any = {
      role: 'TEACHER',
      deletedAt: null,
      teacherProfile: {
        deletedAt: null,
        approvalStatus: 'APPROVED',
        ...(targetInstitute && { instituteId: targetInstitute }),
        ...(query.departmentId && { departmentId: query.departmentId }),
        ...(query.shift && { shift: query.shift as any }),
      },
    };

    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { teacherProfile: { designation: { contains: search, mode: 'insensitive' } } },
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
          teacherProfile: {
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
