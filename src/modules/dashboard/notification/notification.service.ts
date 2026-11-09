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

/**
 * Automated Academic Notification Engine for Edunova IMS
 */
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
  async getStudentNotifications(
    userId: string,
    query?: { unreadOnly?: boolean; limit?: number },
  ) {
    const limit = query?.limit ? Math.min(Number(query.limit), 100) : 50;

    const logs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'STUDENT_NOTIFICATION',
        entityId: userId,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const notifications: InAppNotification[] = logs.map((log) => {
      const meta = (log.metadata as any) || {};
      return {
        id: log.id,
        recipientUserId: userId,
        senderUserId: meta.senderUserId || log.actorId || undefined,
        senderName: meta.senderName || 'Academic Office',
        senderRole: meta.senderRole || 'TEACHER',
        type: meta.type || 'SYSTEM_NOTICE',
        title: meta.title || 'Academic Update',
        message: meta.message || '',
        route: meta.route || '/dashboard/student',
        isRead: !!meta.isRead,
        readAt: meta.readAt || null,
        createdAt: meta.createdAt || log.createdAt.toISOString(),
        metadata: meta.metadata || {},
      };
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const filtered = query?.unreadOnly
      ? notifications.filter((n) => !n.isRead)
      : notifications;

    return {
      success: true,
      total: filtered.length,
      unreadCount,
      data: filtered.slice(0, limit),
    };
  }

  /**
   * 3. Get total unread notifications count
   */
  async getUnreadCount(userId: string): Promise<{ success: boolean; unreadCount: number }> {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'STUDENT_NOTIFICATION',
        entityId: userId,
      },
      take: 100,
    });

    const unreadCount = logs.filter((l) => !(l.metadata as any)?.isRead).length;

    return {
      success: true,
      unreadCount,
    };
  }

  /**
   * 4. Mark a single notification as read
   */
  async markAsRead(userId: string, notificationId: string) {
    const log = await this.prisma.auditLog.findFirst({
      where: {
        id: notificationId,
        entityType: 'STUDENT_NOTIFICATION',
        entityId: userId,
      },
    });

    if (!log) {
      throw new NotFoundException('Notification not found or access denied');
    }

    const currentMeta = (log.metadata as any) || {};
    const updatedMeta = {
      ...currentMeta,
      isRead: true,
      readAt: new Date().toISOString(),
    };

    await this.prisma.auditLog.update({
      where: { id: notificationId },
      data: { metadata: updatedMeta },
    });

    return {
      success: true,
      message: 'Notification marked as read',
      data: {
        id: notificationId,
        isRead: true,
        readAt: updatedMeta.readAt,
      },
    };
  }

  /**
   * 5. Mark all unread notifications as read
   */
  async markAllAsRead(userId: string) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'STUDENT_NOTIFICATION',
        entityId: userId,
      },
      take: 150,
    });

    const unreadLogs = logs.filter((l) => !(l.metadata as any)?.isRead);
    const now = new Date().toISOString();

    await Promise.all(
      unreadLogs.map((log) => {
        const meta = (log.metadata as any) || {};
        return this.prisma.auditLog.update({
          where: { id: log.id },
          data: {
            metadata: {
              ...meta,
              isRead: true,
              readAt: now,
            },
          },
        });
      }),
    );

    return {
      success: true,
      message: `Successfully marked ${unreadLogs.length} notifications as read.`,
      updatedCount: unreadLogs.length,
    };
  }

  /**
   * 6. Delete a notification
   */
  async deleteNotification(userId: string, notificationId: string) {
    await this.prisma.auditLog.deleteMany({
      where: {
        id: notificationId,
        entityType: 'STUDENT_NOTIFICATION',
        entityId: userId,
      },
    });

    return {
      success: true,
      message: 'Notification deleted successfully',
    };
  }
}

