import { Injectable, Logger } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { PrismaService } from '../../../core/prisma/prisma.service.js';
import { RedisService } from '../../../core/redis/redis.service.js';
import type { AuthenticatedUserContext } from '../auth.constants.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthenticatedUserContext> {
  private readonly logger = new Logger(JwtAuthProvider.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate(claims: JwtClaims): Promise<AuthenticatedUserContext | null> {
    const userId = claims.sub;
    if (!userId) {
      return null;
    }

    // Check if session was revoked on logout
    const redis = this.redisService.getClient();
    const revokedAtStr = await redis.get(`auth:user_revoked_at:${userId}`);
    if (revokedAtStr) {
      const revokedAt = parseInt(revokedAtStr, 10);
      const tokenIatMs = (claims.iat || 0) * 1000;
      if (tokenIatMs <= revokedAt) {
        return null;
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: {
          include: { department: { select: { id: true, name: true, code: true } } },
        },
        teacherProfile: {
          include: { department: { select: { id: true, name: true, code: true } } },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE' || user.deletedAt) {
      return null;
    }

    const instituteId =
      user.studentProfile?.instituteId || user.teacherProfile?.instituteId || undefined;

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
      status: user.status as any,
      instituteId,
      studentProfile:
        user.role === 'STUDENT' && user.studentProfile
          ? {
              id: user.studentProfile.id,
              departmentId: user.studentProfile.departmentId,
              departmentName: user.studentProfile.department?.name,
              rollNo: user.studentProfile.rollNo,
              registrationNo: user.studentProfile.registrationNo,
              semester: user.studentProfile.semester,
              shift: user.studentProfile.shift as any,
              instituteId: user.studentProfile.instituteId,
            }
          : undefined,
      teacherProfile:
        user.role === 'TEACHER' && user.teacherProfile
          ? {
              id: user.teacherProfile.id,
              departmentId: user.teacherProfile.departmentId,
              departmentName: user.teacherProfile.department?.name,
              shift: user.teacherProfile.shift as any,
              designation: user.teacherProfile.designation,
              approvalStatus: user.teacherProfile.approvalStatus as any,
              instituteId: user.teacherProfile.instituteId,
            }
          : undefined,
    };
  }
}
