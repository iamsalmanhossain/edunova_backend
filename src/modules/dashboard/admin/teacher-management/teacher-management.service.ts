import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenService } from '@nestjs/authentication';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { PasswordHasherService } from '../../../auth/services/password-hasher.service.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';
import { QueryAdminTeachersDto } from './dto/query-admin-teachers.dto.js';
import { UserService } from '../../../user/user.service.js';
import { UpdateUserProfileDto } from '../../../user/dto/update-user-profile.dto.js';

@Injectable()
export class TeacherManagementService {
  private readonly logger = new Logger(TeacherManagementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly adminPolicy: AdminPolicy,
    private readonly tokenService: TokenService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly configService: ConfigService,
    private readonly userService: UserService,
  ) {}

  /**
   * Retrieves all teachers with status, approvalStatus, department, and pagination filters
   */
  async getAllTeachers(adminUser: AuthenticatedUserContext, query: QueryAdminTeachersDto) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to view teachers directory');
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const targetInstitute =
      adminUser.role === 'SUPER_ADMIN' ? query.instituteId : adminUser.instituteId;

    const normalizedShift =
      query.shift === ('FIRST' as any) || query.shift === ('FIRST_SHIFT' as any)
        ? 'FIRST_SHIFT'
        : query.shift === ('SECOND' as any) || query.shift === ('SECOND_SHIFT' as any)
          ? 'SECOND_SHIFT'
          : query.shift;

    const where: any = {
      role: 'TEACHER',
      deletedAt: null,
      ...(query.status && { status: query.status as any }),
      teacherProfile: {
        deletedAt: null,
        ...(targetInstitute && { instituteId: targetInstitute }),
        ...(query.departmentId && { departmentId: query.departmentId }),
        ...(normalizedShift && { shift: normalizedShift as any }),
        ...(query.approvalStatus && { approvalStatus: query.approvalStatus as any }),
      },
    };

    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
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
          createdAt: true,
          emailVerifiedAt: true,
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

  /**
   * Retrieves pending teacher registrations within admin's institute scope
   */
  async getPendingTeachers(adminUser: AuthenticatedUserContext) {
    if (!this.adminPolicy.approveTeacher(adminUser)) {
      throw new ForbiddenException('You do not have permission to review teacher registrations');
    }

    const whereScope: any = {
      approvalStatus: 'PENDING',
      deletedAt: null,
    };

    if (adminUser.role !== 'SUPER_ADMIN' && adminUser.instituteId) {
      whereScope.instituteId = adminUser.instituteId;
    }

    const pendingTeachers = await this.prisma.teacherProfile.findMany({
      where: whereScope,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            emailVerifiedAt: true,
            createdAt: true,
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
      orderBy: { createdAt: 'desc' },
    });

    return { teachers: pendingTeachers };
  }

  /**
   * Approves a pending teacher account
   */
  async approveTeacher(
    adminUser: AuthenticatedUserContext,
    teacherId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { id: teacherId },
      include: { user: true },
    });

    if (!teacher || teacher.deletedAt) {
      throw new NotFoundException('Teacher profile not found');
    }

    if (!this.adminPolicy.approveTeacher(adminUser, teacher.instituteId)) {
      throw new ForbiddenException(
        'You do not have administrative authority over this institute',
      );
    }

    if (teacher.approvalStatus === 'APPROVED') {
      throw new BadRequestException('Teacher profile has already been approved');
    }

    const updated = await this.prisma.teacherProfile.update({
      where: { id: teacherId },
      data: {
        approvalStatus: 'APPROVED',
        approvedById: adminUser.id,
        approvedAt: new Date(),
        rejectionReason: null,
      },
    });

    await this.auditService.logEvent({
      actorId: adminUser.id,
      action: 'TEACHER_APPROVED',
      entityType: 'TeacherProfile',
      entityId: teacherId,
      ipAddress,
      userAgent,
      metadata: { teacherUserId: teacher.userId, instituteId: teacher.instituteId },
    });

    return {
      success: true,
      message: 'Teacher has been successfully approved',
      teacher: {
        id: updated.id,
        approvalStatus: updated.approvalStatus,
        approvedAt: updated.approvedAt,
      },
    };
  }

  /**
   * Rejects a pending teacher account with reason
   */
  async rejectTeacher(
    adminUser: AuthenticatedUserContext,
    teacherId: string,
    rejectionReason?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { id: teacherId },
    });

    if (!teacher || teacher.deletedAt) {
      throw new NotFoundException('Teacher profile not found');
    }

    if (!this.adminPolicy.approveTeacher(adminUser, teacher.instituteId)) {
      throw new ForbiddenException(
        'You do not have administrative authority over this institute',
      );
    }

    const updated = await this.prisma.teacherProfile.update({
      where: { id: teacherId },
      data: {
        approvalStatus: 'REJECTED',
        approvedById: adminUser.id,
        approvedAt: new Date(),
        rejectionReason: rejectionReason || 'Application rejected by administration',
      },
    });

    await this.auditService.logEvent({
      actorId: adminUser.id,
      action: 'TEACHER_REJECTED',
      entityType: 'TeacherProfile',
      entityId: teacherId,
      ipAddress,
      userAgent,
      metadata: { reason: rejectionReason, instituteId: teacher.instituteId },
    });

    return {
      success: true,
      message: 'Teacher registration has been rejected',
      teacher: {
        id: updated.id,
        approvalStatus: updated.approvalStatus,
        rejectionReason: updated.rejectionReason,
      },
    };
  }

  /**
   * Suspends, activates, or deactivates a user account
   */
  async updateUserStatus(
    adminUser: AuthenticatedUserContext,
    targetUserId: string,
    newStatus: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'DEACTIVATED',
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (adminUser.id === targetUserId) {
      throw new BadRequestException('Administrators cannot change their own status');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { studentProfile: true, teacherProfile: true },
    });

    if (!targetUser || targetUser.deletedAt) {
      throw new NotFoundException('Target user not found');
    }

    const targetInstituteId =
      targetUser.studentProfile?.instituteId || targetUser.teacherProfile?.instituteId;

    if (!this.adminPolicy.manageUsers(adminUser, targetInstituteId)) {
      throw new ForbiddenException('You do not have authority to manage users in this institute');
    }

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status: newStatus as any },
    });

    if (newStatus === 'SUSPENDED' || newStatus === 'DEACTIVATED') {
      await this.tokenService.revokeAll(targetUserId);
      await this.prisma.authSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.auditService.logEvent({
      actorId: adminUser.id,
      action: 'USER_STATUS_UPDATED',
      entityType: 'User',
      entityId: targetUserId,
      ipAddress,
      userAgent,
      metadata: { previousStatus: targetUser.status, newStatus },
    });

    return {
      success: true,
      message: `User status successfully updated to ${newStatus}`,
    };
  }

  /**
   * Get audit logs with pagination and filters (Admin only)
   */
  async getAuditLogs(query: { page?: number; limit?: number; action?: string; actorId?: string }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.action) {
      where.action = { contains: query.action, mode: 'insensitive' };
    }
    if (query.actorId) {
      where.actorId = query.actorId;
    }

    const [total, items] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: {
            select: { id: true, name: true, email: true, role: true },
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
   * Safe Admin Bootstrap: runs only if configured and no admin exists
   */
  async bootstrapAdmin() {
    const isEnabled = this.configService.get<boolean>('bootstrap.enabled', false);
    if (!isEnabled) {
      return { message: 'Bootstrap is disabled in configuration' };
    }

    const email = this.configService.get<string>('bootstrap.email');
    const password = this.configService.get<string>('bootstrap.password');

    if (!email || !password) {
      throw new BadRequestException(
        'ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD must be configured',
      );
    }

    const existingAdmin = await this.prisma.user.findFirst({
      where: {
        OR: [{ role: 'ADMIN' }, { role: 'SUPER_ADMIN' }, { email: email.toLowerCase() }],
      },
    });

    if (existingAdmin) {
      this.logger.log('Admin account already exists. Bootstrap skipped.');
      return { message: 'Admin account already exists. Bootstrap skipped.' };
    }

    const passwordHash = await this.passwordHasher.hashPassword(password);
    const admin = await this.prisma.user.create({
      data: {
        name: 'System Administrator',
        email: email.trim().toLowerCase(),
        password: passwordHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });

    await this.auditService.logEvent({
      actorId: admin.id,
      action: 'ADMIN_BOOTSTRAPPED',
      entityType: 'User',
      entityId: admin.id,
    });

    this.logger.log('Default administrator bootstrapped successfully');
    return { success: true, message: 'Administrator account bootstrapped successfully' };
  }

  /**
   * Retrieves single teacher details by user ID or teacherProfile ID
   */
  async getTeacherById(adminUser: AuthenticatedUserContext, id: string) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to view teachers');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { teacherProfile: { id } }],
        role: 'TEACHER',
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
        teacherProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Teacher not found');
    }

    if (adminUser.role === 'ADMIN' && user.teacherProfile?.instituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only view teachers from your own institute');
    }

    return {
      success: true,
      data: user,
    };
  }

  /**
   * Admin updates teacher profile by ID
   */
  async updateTeacherById(
    adminUser: AuthenticatedUserContext,
    id: string,
    dto: UpdateUserProfileDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to manage teachers');
    }

    const targetUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { teacherProfile: { id } }],
        role: 'TEACHER',
        deletedAt: null,
      },
      include: { teacherProfile: true },
    });

    if (!targetUser) {
      throw new NotFoundException('Teacher not found');
    }

    if (adminUser.role === 'ADMIN' && targetUser.teacherProfile?.instituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only update teachers from your own institute');
    }

    return this.userService.updateProfile(targetUser.id, dto, ipAddress, userAgent);
  }

  /**
   * Admin gets any user profile by user ID
   */
  async getUserById(adminUser: AuthenticatedUserContext, userId: string) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to view users');
    }

    const res = await this.userService.findOne(userId);
    const targetInstituteId =
      res.data?.studentProfile?.instituteId || res.data?.teacherProfile?.instituteId;

    if (adminUser.role === 'ADMIN' && targetInstituteId && targetInstituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only view users in your own institute');
    }

    return res;
  }

  /**
   * Admin updates any user profile by user ID
   */
  async updateUserById(
    adminUser: AuthenticatedUserContext,
    userId: string,
    dto: UpdateUserProfileDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to manage users');
    }

    const res = await this.userService.findOne(userId);
    const targetInstituteId =
      res.data?.studentProfile?.instituteId || res.data?.teacherProfile?.instituteId;

    if (adminUser.role === 'ADMIN' && targetInstituteId && targetInstituteId !== adminUser.instituteId) {
      throw new ForbiddenException('You can only update users in your own institute');
    }

    return this.userService.updateProfile(userId, dto, ipAddress, userAgent);
  }

  /**
   * Soft deletes a teacher and associated profile, revokes sessions, logs audit event
   */
  async deleteTeacher(
    adminUser: AuthenticatedUserContext,
    id: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('You do not have permission to delete teachers');
    }

    // Find teacher by user ID or teacherProfile ID
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id }, { teacherProfile: { id } }],
        role: 'TEACHER',
        deletedAt: null,
      },
      include: {
        teacherProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user || !user.teacherProfile) {
      throw new NotFoundException(`Teacher with ID '${id}' not found or already deleted`);
    }

    if (!this.adminPolicy.manageUsers(adminUser, user.teacherProfile.instituteId)) {
      throw new ForbiddenException('You can only delete teachers from your own institute');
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
      this.prisma.teacherProfile.update({
        where: { id: user.teacherProfile.id },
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
      action: 'TEACHER_SOFT_DELETED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
      metadata: {
        teacherName: user.name,
        teacherEmail: user.email,
        teacherProfileId: user.teacherProfile.id,
        instituteCode: user.teacherProfile.institute?.code,
        instituteId: user.teacherProfile.instituteId,
      },
    });

    return {
      success: true,
      message: `Teacher '${user.name}' has been soft deleted successfully`,
    };
  }

}
