import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditEventPayload {
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async logEvent(payload: AuditEventPayload): Promise<void> {
    try {
      const sanitizedMetadata = this.sanitizeMetadata(payload.metadata);

      await this.prisma.auditLog.create({
        data: {
          actorId: payload.actorId || null,
          action: payload.action,
          entityType: payload.entityType || null,
          entityId: payload.entityId || null,
          ipAddress: payload.ipAddress || null,
          userAgent: payload.userAgent || null,
          metadata: sanitizedMetadata ?? undefined,
        },
      });
    } catch (err: any) {
      this.logger.error(`Failed to record audit event [${payload.action}]: ${err.message}`);
    }
  }

  private sanitizeMetadata(data?: Record<string, any>): Record<string, any> | null {
    if (!data) return null;
    const sanitized = { ...data };
    const sensitiveKeys = [
      'password',
      'token',
      'refreshToken',
      'otp',
      'secret',
      'authorization',
      'cookie',
    ];

    for (const key of Object.keys(sanitized)) {
      const lower = key.toLowerCase();
      if (sensitiveKeys.some((s) => lower.includes(s))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
        sanitized[key] = this.sanitizeMetadata(sanitized[key]);
      }
    }

    return sanitized;
  }
}
