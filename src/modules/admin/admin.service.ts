import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenService } from '@nestjs/authentication';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { PasswordHasherService } from '../auth/services/password-hasher.service.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly adminPolicy: AdminPolicy,
    private readonly tokenService: TokenService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly configService: ConfigService,
  ) {}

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

    // If account was suspended or deactivated, revoke all active sessions immediately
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
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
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
}
