import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { createHash } from 'crypto';
import { PrismaService } from '../../../core/prisma/prisma.service.js';
import { RedisService } from '../../../core/redis/redis.service.js';
import { AuditService } from '../../../core/audit/audit.service.js';
import { OtpService } from './otp.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { StudentRegisterDto } from '../dto/student-register.dto.js';
import { TeacherRegisterDto } from '../dto/teacher-register.dto.js';
import { VerifyEmailOtpDto } from '../dto/verify-email-otp.dto.js';
import { ResendEmailOtpDto } from '../dto/resend-email-otp.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { ForgotPasswordDto } from '../dto/forgot-password.dto.js';
import { ResetPasswordDto } from '../dto/reset-password.dto.js';
import { ClaimStudentAccountDto } from '../dto/claim-student-account.dto.js';
import { AuthenticatedUserContext } from '../auth.constants.js';
import { InstitutionStaffRole } from '@prisma/client';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly otpService: OtpService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly tokenService: TokenService,
    private readonly auditService: AuditService,
  ) { }

  /**
   * Register a new Student account
   */
  async registerStudent(dto: StudentRegisterDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verify institute exists and is active
    const institute = await this.prisma.institute.findUnique({
      where: { id: dto.instituteId },
    });
    if (!institute || !institute.isActive) {
      throw new BadRequestException('Selected institute does not exist or is inactive');
    }

    // 2. Verify department exists and is offered by this institute
    const instituteDept = await this.prisma.instituteDepartment.findUnique({
      where: {
        instituteId_departmentId: {
          instituteId: dto.instituteId,
          departmentId: dto.departmentId,
        },
      },
      include: { department: true },
    });
    if (!instituteDept || !instituteDept.isActive || instituteDept.department.deletedAt) {
      throw new BadRequestException('Selected department is not offered by this institute');
    }

    // 3. Check for existing account by email or phone
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email },
          ...(dto.phone ? [{ phone: dto.phone }] : []),
        ],
      },
    });
    if (existingUser) {
      throw new ConflictException('An account with this email or phone number already exists');
    }

    // 4. Verify uniqueness of rollNo within [instituteId, departmentId, shift]
    const existingStudent = await this.prisma.studentProfile.findFirst({
      where: {
        instituteId: dto.instituteId,
        departmentId: dto.departmentId,
        shift: dto.shift as any,
        rollNo: dto.rollNo.trim(),
        deletedAt: null,
      },
    });
    if (existingStudent) {
      if (existingStudent.isClaimed) {
        throw new ConflictException(
          `Student with roll ${dto.rollNo} already exists in this department and shift`,
        );
      }
      // If student was pre-enrolled by a teacher (isClaimed === false), seamlessly claim it!
      return this.claimStudentAccount(
        {
          departmentId: dto.departmentId,
          shift: dto.shift as any,
          rollNo: dto.rollNo.trim(),
          registrationNo: dto.registrationNo?.trim(),
          email: dto.email,
          password: dto.password,
          phone: dto.phone,
          name: dto.name,
        },
        ipAddress,
        userAgent,
      );
    }

    // 5. Verify uniqueness of registrationNo if provided
    if (dto.registrationNo && dto.registrationNo.trim()) {
      const existingRegistration = await this.prisma.studentProfile.findFirst({
        where: {
          registrationNo: dto.registrationNo.trim(),
          deletedAt: null,
        },
      });
      if (existingRegistration) {
        throw new ConflictException(
          `Student with registration number '${dto.registrationNo}' already exists`,
        );
      }
    }

    // 6. Hash password with Argon2id
    const passwordHash = await this.passwordHasher.hashPassword(dto.password);

    // 6. Create user & profile in a single atomic transaction
    const user = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          phone: dto.phone || null,
          password: passwordHash,
          role: 'STUDENT',
          status: 'ACTIVE',
          emailVerifiedAt: null,
        },
      });

      await tx.studentProfile.create({
        data: {
          userId: newUser.id,
          instituteId: dto.instituteId,
          departmentId: dto.departmentId,
          rollNo: dto.rollNo.trim(),
          registrationNo: dto.registrationNo?.trim() || null,
          semester: dto.semester,
          shift: dto.shift as any,
          session: dto.session?.trim() || null,
          gender: dto.gender || null,
        },
      });

      return newUser;
    });

    // 7. Send verification OTP
    await this.otpService.sendOtp(email, 'email_verification');

    // 8. Audit log
    await this.auditService.logEvent({
      actorId: user.id,
      action: 'STUDENT_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
      metadata: { role: 'STUDENT', instituteId: dto.instituteId, departmentId: dto.departmentId },
    });

    return {
      success: true,
      message: 'Student registration successful. A verification OTP has been sent to your email.',
      userId: user.id,
    };
  }

  /**
   * Register a new Teacher account (Server-enforced PENDING approval)
   */
  async registerTeacher(dto: TeacherRegisterDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verify institute exists and is active
    const institute = await this.prisma.institute.findUnique({
      where: { id: dto.instituteId },
    });
    if (!institute || !institute.isActive) {
      throw new BadRequestException('Selected institute does not exist or is inactive');
    }

    // 2. Verify department exists and is offered by this institute
    const instituteDept = await this.prisma.instituteDepartment.findUnique({
      where: {
        instituteId_departmentId: {
          instituteId: dto.instituteId,
          departmentId: dto.departmentId,
        },
      },
      include: { department: true },
    });
    if (!instituteDept || !instituteDept.isActive || instituteDept.department.deletedAt) {
      throw new BadRequestException('Selected department is not offered by this institute');
    }

    // 3. Check for duplicate account
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email },
          ...(dto.phone ? [{ phone: dto.phone }] : []),
        ],
      },
    });
    if (existingUser) {
      throw new ConflictException('An account with this email or phone number already exists');
    }

    // 4. Hash password
    const passwordHash = await this.passwordHasher.hashPassword(dto.password);

    // 5. Create user & profile with PENDING approval status
    const user = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          phone: dto.phone || null,
          password: passwordHash,
          role: 'TEACHER',
          status: 'ACTIVE',
          emailVerifiedAt: null,
        },
      });

      await tx.teacherProfile.create({
        data: {
          userId: newUser.id,
          instituteId: dto.instituteId,
          departmentId: dto.departmentId,
          shift: dto.shift as any,
          designation: dto.designation?.trim() || null,
          qualification: dto.qualification?.trim() || null,
          gender: dto.gender || null,
          approvalStatus: 'PENDING',
        },
      });

      // Auto-sync teacher profile into InstitutionStaff
      let staffRole: InstitutionStaffRole = InstitutionStaffRole.INSTRUCTOR;
      const desigLower = (dto.designation || '').toLowerCase();
      if (desigLower.includes('principal') || desigLower.includes('অধ্যক্ষ')) {
        staffRole = InstitutionStaffRole.PRINCIPAL;
      } else if (desigLower.includes('chief') || desigLower.includes('প্রধান')) {
        staffRole = InstitutionStaffRole.CHIEF_INSTRUCTOR;
      } else if (desigLower.includes('junior') || desigLower.includes('জুনিয়র')) {
        staffRole = InstitutionStaffRole.JUNIOR_INSTRUCTOR;
      }

      await tx.institutionStaff.create({
        data: {
          instituteId: dto.instituteId,
          userId: newUser.id,
          departmentId: dto.departmentId,
          name: dto.name.trim(),
          designation: dto.designation?.trim() || 'Instructor',
          role: staffRole,
          shift: dto.shift as any,
          source: 'AUTO_TEACHER',
          isPublished: true,
          displayOrder: staffRole === InstitutionStaffRole.PRINCIPAL ? 1 : 10,
        },
      });

      return newUser;
    });

    // 5. Send verification OTP
    await this.otpService.sendOtp(email, 'email_verification');

    // 6. Audit log
    await this.auditService.logEvent({
      actorId: user.id,
      action: 'TEACHER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
      metadata: { role: 'TEACHER', approvalStatus: 'PENDING', instituteId: dto.instituteId },
    });

    return {
      success: true,
      message:
        'Teacher registration received. Please verify your email. Academic permissions will be activated upon administrator approval.',
      userId: user.id,
    };
  }

  /**
   * Check if a student roll is already enrolled or pre-enrolled
   */
  async checkStudentRoll(departmentId: string, shift: string, rollNo: string) {
    if (!departmentId || !rollNo) {
      return { exists: false, isClaimed: false };
    }
    const normalizedShift =
      shift === 'FIRST' ? 'FIRST_SHIFT' : shift === 'SECOND' ? 'SECOND_SHIFT' : shift;

    const studentProfile = await this.prisma.studentProfile.findFirst({
      where: {
        departmentId,
        shift: normalizedShift as any,
        rollNo: rollNo.trim(),
        deletedAt: null,
      },
      include: {
        department: { select: { id: true, name: true, code: true } },
      },
    });

    if (!studentProfile) {
      return { exists: false, isClaimed: false };
    }

    return {
      exists: true,
      isClaimed: studentProfile.isClaimed,
      rollNo: studentProfile.rollNo,
      department: studentProfile.department,
      shift: studentProfile.shift,
    };
  }

  /**
   * Claim and activate a pre-enrolled student account (created by a teacher or administrator)
   */
  async claimStudentAccount(
    dto: ClaimStudentAccountDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const email = dto.email.trim().toLowerCase();

    const normalizedShift =
      (dto.shift as string) === 'FIRST'
        ? 'FIRST_SHIFT'
        : (dto.shift as string) === 'SECOND'
          ? 'SECOND_SHIFT'
          : dto.shift;

    // 1. Look up student profile by department, shift, rollNo
    const studentProfile = await this.prisma.studentProfile.findFirst({
      where: {
        departmentId: dto.departmentId,
        shift: normalizedShift as any,
        rollNo: dto.rollNo.trim(),
        deletedAt: null,
      },
      include: {
        user: true,
        institute: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
      },
    });

    if (!studentProfile) {
      throw new NotFoundException(
        `No pre-enrolled student found with roll number '${dto.rollNo}' in this department and shift.`,
      );
    }

    if (studentProfile.isClaimed) {
      throw new ConflictException(
        `The student account for roll '${dto.rollNo}' has already been claimed and activated. Please log in directly.`,
      );
    }

    // 2. Check if email is already taken by another account
    const existingUser = await this.prisma.user.findFirst({
      where: { email, id: { not: studentProfile.userId }, deletedAt: null },
    });
    if (existingUser) {
      throw new ConflictException('This email address is already in use by another account');
    }

    // 3. Hash student's password
    const passwordHash = await this.passwordHasher.hashPassword(dto.password);

    // 4. Update user & studentProfile atomically
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: studentProfile.userId },
        data: {
          name: dto.name?.trim() || studentProfile.user.name,
          email,
          phone: dto.phone?.trim() || studentProfile.user.phone,
          password: passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      });

      return tx.studentProfile.update({
        where: { id: studentProfile.id },
        data: {
          isClaimed: true,
          ...(dto.registrationNo && { registrationNo: dto.registrationNo.trim() }),
        },
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, role: true, status: true },
          },
          department: { select: { id: true, name: true, code: true } },
          institute: { select: { id: true, name: true, code: true } },
        },
      });
    });

    // 5. Issue JWT tokens so student is logged in immediately
    const issued = await this.tokenService.issue(updated.userId, {
      claims: {
        role: 'STUDENT',
        instituteId: updated.instituteId,
      },
    });

    const refreshTokenHash = createHash('sha256').update(issued.refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.authSession.create({
      data: {
        userId: updated.userId,
        refreshTokenHash,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        expiresAt,
        lastUsedAt: new Date(),
      },
    });

    // 6. Audit event
    await this.auditService.logEvent({
      actorId: updated.userId,
      action: 'STUDENT_ACCOUNT_CLAIMED',
      entityType: 'StudentProfile',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: {
        rollNo: updated.rollNo,
        departmentId: updated.departmentId,
        shift: updated.shift,
      },
    });

    return {
      success: true,
      message: 'Student account claimed and activated successfully. Welcome!',
      data: {
        student: updated,
        tokens: {
          accessToken: issued.accessToken,
          refreshToken: issued.refreshToken,
        },
      },
    };
  }

  /**
   * Verify Email using Redis OTP
   */
  async verifyEmail(dto: VerifyEmailOtpDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verify and atomically consume OTP
    const verifyResult = await this.otpService.verifyOtp(email, 'email_verification', dto.otp);

    if (verifyResult.status === 'EXPIRED_OR_NOT_FOUND') {
      throw new BadRequestException('Verification code has expired or was not requested.');
    }
    if (verifyResult.status === 'MAX_ATTEMPTS_EXCEEDED') {
      throw new BadRequestException('Maximum verification attempts exceeded. Please request a new OTP.');
    }
    if (verifyResult.status === 'INVALID') {
      throw new BadRequestException(
        `Invalid verification code. Attempts remaining: ${verifyResult.remainingAttempts ?? 0}`,
      );
    }

    // 2. Locate user and mark email verified
    const user = await this.prisma.user.findUnique({
      where: { email },
    });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });

    // 3. Audit log
    await this.auditService.logEvent({
      actorId: user.id,
      action: 'EMAIL_VERIFIED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return {
      success: true,
      message: 'Email verified successfully. You may now log in to Edunova IMS.',
    };
  }

  /**
   * Resend Email Verification OTP
   */
  async resendEmailOtp(dto: ResendEmailOtpDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Anti-enumeration: return generic success response even if user doesn't exist or already verified
    if (!user || user.emailVerifiedAt) {
      return {
        success: true,
        message: 'If an unverified account exists for this email, a new verification code has been dispatched.',
      };
    }

    const result = await this.otpService.sendOtp(email, 'email_verification');
    if (!result.success) {
      throw new BadRequestException(
        `Please wait ${result.cooldownRemaining} seconds before requesting another verification code.`,
      );
    }

    return {
      success: true,
      message: 'If an unverified account exists for this email, a new verification code has been dispatched.',
    };
  }

  /**
   * Login with email & password, returning JWT access token and refresh token
   */
  async login(
    dto: LoginDto,
    ipAddress?: string,
    userAgent?: string,
    requireAdmin = false,
  ) {
    const email = dto.email.trim().toLowerCase();

    // 1. Look up user
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        studentProfile: true,
        teacherProfile: true,
      },
    });

    // Generic error for account enumeration defense
    if (!user || user.deletedAt) {
      await this.auditService.logEvent({
        action: requireAdmin ? 'ADMIN_LOGIN_FAILED' : 'LOGIN_FAILED',
        ipAddress,
        userAgent,
        metadata: { reason: 'USER_NOT_FOUND', email },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    // 2. Verify password with Argon2
    const passwordValid = await this.passwordHasher.verifyPassword(user.password, dto.password);
    if (!passwordValid) {
      await this.auditService.logEvent({
        actorId: user.id,
        action: requireAdmin ? 'ADMIN_LOGIN_FAILED' : 'LOGIN_FAILED',
        ipAddress,
        userAgent,
        metadata: { reason: 'INVALID_PASSWORD' },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    // 3. Enforce administrator role if admin login route was invoked
    if (requireAdmin && user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      await this.auditService.logEvent({
        actorId: user.id,
        action: 'ADMIN_LOGIN_REJECTED',
        ipAddress,
        userAgent,
        metadata: { reason: 'NOT_AN_ADMIN', role: user.role },
      });
      throw new ForbiddenException('Access denied. Administrator privileges required.');
    }

    // 4. Verify account status
    if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED') {
      await this.auditService.logEvent({
        actorId: user.id,
        action: 'LOGIN_REJECTED',
        ipAddress,
        userAgent,
        metadata: { status: user.status },
      });
      throw new ForbiddenException(`Your account is ${user.status.toLowerCase()}. Please contact administration.`);
    }

    // 5. Verify email verification
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException(
        'Email address has not been verified. Please complete email verification before logging in.',
      );
    }

    // 6. Issue JWT access token and rotating refresh token via official TokenService
    const instituteId =
      user.studentProfile?.instituteId || user.teacherProfile?.instituteId || undefined;

    const issued = await this.tokenService.issue(user.id, {
      claims: {
        role: user.role,
        instituteId,
      },
    });

    // 7. Record session in PostgreSQL auth_sessions (30 days for offline-friendly mobile sessions)
    const refreshTokenHash = createHash('sha256').update(issued.refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await this.prisma.authSession.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        expiresAt,
        lastUsedAt: new Date(),
      },
    });

    // 8. Update lastLoginAt and clear past logout revocation markers
    await this.redisService.getClient().del(`auth:user_revoked_at:${user.id}`);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // 9. Audit event
    await this.auditService.logEvent({
      actorId: user.id,
      action: requireAdmin ? 'ADMIN_LOGIN_SUCCESS' : 'LOGIN_SUCCESS',
      ipAddress,
      userAgent,
      metadata: { role: user.role },
    });

    return {

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        instituteId,
        ...(user.role === 'TEACHER' && {
          teacherApprovalStatus: user.teacherProfile?.approvalStatus ?? 'PENDING',
          teacherProfile: user.teacherProfile
            ? {
                id: user.teacherProfile.id,
                departmentId: user.teacherProfile.departmentId,
                shift: user.teacherProfile.shift,
                designation: user.teacherProfile.designation,
                approvalStatus: user.teacherProfile.approvalStatus,
                instituteId: user.teacherProfile.instituteId,
              }
            : null,
        }),
        ...(user.role === 'STUDENT' && {
          studentProfile: user.studentProfile
            ? {
                id: user.studentProfile.id,
                departmentId: user.studentProfile.departmentId,
                rollNo: user.studentProfile.rollNo,
                registrationNo: user.studentProfile.registrationNo,
                semester: user.studentProfile.semester,
                shift: user.studentProfile.shift,
                instituteId: user.studentProfile.instituteId,
              }
            : null,
        }),
      },
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
    };
  }

  /**
   * Dedicated Admin Login: verifies email & password and strictly enforces ADMIN / SUPER_ADMIN role
   */
  async loginAdmin(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    return this.login(dto, ipAddress, userAgent, true);
  }

  /**
   * Refresh Token rotation with reuse detection
   */
  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    try {
      const result = await this.tokenService.refresh(refreshToken);

      // Hash old and new refresh tokens to maintain session table
      const oldHash = createHash('sha256').update(refreshToken).digest('hex');
      const newHash = createHash('sha256').update(result.refreshToken).digest('hex');

      await this.prisma.authSession.updateMany({
        where: { refreshTokenHash: oldHash },
        data: {
          refreshTokenHash: newHash,
          lastUsedAt: new Date(),
          ipAddress: ipAddress || undefined,
          userAgent: userAgent || undefined,
        },
      });

      return {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      };
    } catch (err: any) {
      this.logger.warn(`Refresh token failed or reuse detected: ${err.message}`);
      throw new UnauthorizedException('Invalid or revoked refresh token');
    }
  }

  /**
   * Log out current session
   */
  async logout(user: AuthenticatedUserContext, refreshToken?: string) {
    // 1. Mark token revocation in Redis so current access token is immediately rejected
    await this.redisService
      .getClient()
      .set(`auth:user_revoked_at:${user.id}`, Date.now().toString(), 'EX', 30 * 24 * 60 * 60);

    if (refreshToken) {
      try {
        await this.tokenService.revoke(refreshToken);
        const hash = createHash('sha256').update(refreshToken).digest('hex');
        await this.prisma.authSession.updateMany({
          where: { userId: user.id, refreshTokenHash: hash },
          data: { revokedAt: new Date() },
        });
      } catch (err: any) {
        this.logger.debug(`Logout revoke token: ${err.message}`);
      }
    }

    await this.auditService.logEvent({
      actorId: user.id,
      action: 'LOGOUT',
    });

    return { success: true, message: 'Logged out successfully' };
  }

  /**
   * Log out all sessions across all devices
   */
  async logoutAll(user: AuthenticatedUserContext) {
    // 1. Mark token revocation in Redis so all current access tokens are rejected
    await this.redisService
      .getClient()
      .set(`auth:user_revoked_at:${user.id}`, Date.now().toString(), 'EX', 30 * 24 * 60 * 60);

    await this.tokenService.revokeAll(user.id);

    await this.prisma.authSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.logEvent({
      actorId: user.id,
      action: 'LOGOUT_ALL_DEVICES',
    });

    return { success: true, message: 'All active sessions have been revoked' };
  }

  /**
   * Forgot password: sends OTP without disclosing account existence
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user && user.status === 'ACTIVE' && !user.deletedAt) {
      await this.otpService.sendOtp(email, 'password_reset');
    }

    return {
      success: true,
      message: 'If an account exists with this email, a password reset code has been dispatched.',
    };
  }

  /**
   * Reset password with single-use OTP and session invalidation
   */
  async resetPassword(dto: ResetPasswordDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verify and consume OTP
    const verifyResult = await this.otpService.verifyOtp(email, 'password_reset', dto.otp);
    if (verifyResult.status === 'EXPIRED_OR_NOT_FOUND') {
      throw new BadRequestException('Reset code has expired or was not requested.');
    }
    if (verifyResult.status === 'MAX_ATTEMPTS_EXCEEDED') {
      throw new BadRequestException('Maximum attempts exceeded. Please request a new reset code.');
    }
    if (verifyResult.status === 'INVALID') {
      throw new BadRequestException(
        `Invalid reset code. Attempts remaining: ${verifyResult.remainingAttempts ?? 0}`,
      );
    }

    // 2. Find user
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('Account not found');
    }

    // 3. Hash new password
    const newPasswordHash = await this.passwordHasher.hashPassword(dto.newPassword);

    // 4. Update password
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: newPasswordHash },
    });

    // 5. Invalidate all existing sessions and refresh tokens (OWASP standard!)
    await this.tokenService.revokeAll(user.id);
    await this.prisma.authSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    // 6. Audit log
    await this.auditService.logEvent({
      actorId: user.id,
      action: 'PASSWORD_RESET_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });

    return {
      success: true,
      message: 'Password reset successful. All existing sessions have been terminated. Please log in with your new password.',
    };
  }

  /**
   * Inspect current user's active sessions
   */
  async getSessions(userId: string) {
    const sessions = await this.prisma.authSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
      orderBy: { lastUsedAt: 'desc' },
    });

    return { sessions };
  }

  /**
   * Revoke a specific session
   */
  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.authSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new NotFoundException('Session not found or does not belong to you');
    }

    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return { success: true, message: 'Session revoked successfully' };
  }
}
