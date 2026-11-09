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
}
