import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../core/prisma/prisma.service.js';

export type NotificationType =
  | 'RESULT_PUBLISHED'
  | 'LECTURE_NOTE_ADDED'
  | 'EXAM_ANNOUNCED'
  | 'DIARY_ENTRY_ADDED'
  | 'SYSTEM_NOTICE';

export interface InAppNotification {
  id: string;
  recipientUserId: string;
  senderUserId?: string;
  senderName: string;
  senderRole: string;
  type: NotificationType;
  title: string;
  message: string;
  route: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface SendTargetedNotificationDto {
  instituteId: string;
  departmentId: string;
  semester: number;
  shift: string;
  type: NotificationType;
  title: string;
  message: string;
  route: string;
  senderUserId?: string;
  senderName: string;
  senderRole: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 1. Send targeted notifications strictly to students of matching
   * Institute, Department, Semester, and Shift
   */
  async sendTargetedNotification(dto: SendTargetedNotificationDto): Promise<{
    success: boolean;
    recipientCount: number;
    message: string;
  }> {
    // 1. Query students with strict academic filter
    const students = await this.prisma.studentProfile.findMany({
      where: {
        instituteId: dto.instituteId,
        departmentId: dto.departmentId,
        semester: dto.semester,
        shift: dto.shift as any,
        deletedAt: null,
      },
      select: {
        id: true,
        userId: true,
        rollNo: true,
      },
    });

    if (students.length === 0) {
      return {
        success: true,
        recipientCount: 0,
        message: 'No active students found in this department, semester, and shift.',
      };
    }

    const now = new Date().toISOString();

    // 2. Prepare notifications for each target student
    const auditData = students.map((student) => ({
      actorId: dto.senderUserId || null,
      action: `NOTIF_${dto.type}`,
      entityType: 'STUDENT_NOTIFICATION',
      entityId: student.userId,
      metadata: {
        id: randomUUID(),
        recipientUserId: student.userId,
        studentProfileId: student.id,
        rollNo: student.rollNo,
        senderUserId: dto.senderUserId,
        senderName: dto.senderName,
        senderRole: dto.senderRole,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        route: dto.route,
        isRead: false,
        readAt: null,
        createdAt: now,
        academicContext: {
          instituteId: dto.instituteId,
          departmentId: dto.departmentId,
          semester: dto.semester,
          shift: dto.shift,
        },
        metadata: dto.metadata || {},
      },
    }));

    // 3. Bulk insert notifications via audit log
    await this.prisma.auditLog.createMany({
      data: auditData,
    });

    return {
      success: true,
      recipientCount: students.length,
      message: `Notification successfully dispatched to ${students.length} targeted students.`,
    };
  }

  /**
   * 2. Get notifications for the authenticated student/user
   */
}
