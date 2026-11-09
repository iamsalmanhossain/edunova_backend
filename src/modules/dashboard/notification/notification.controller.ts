import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';
import { NotificationService } from './notification.service.js';

/**
 * Student In-App Academic Notification Controller
 */
@Controller(['notifications', 'api/v1/notifications', 'dashboard/notifications', 'api/v1/dashboard/notifications'])
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  /**
   * 1. Get in-app notifications for current user
   */
  @Can.Anyone()
  @Get()
  async getNotifications(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationService.getStudentNotifications(user.id, {
      unreadOnly: unreadOnly === 'true' || unreadOnly === '1',
      limit: limit ? Number(limit) : undefined,
    });
  }

  /**
   * 2. Get unread notifications count (for bell badge)
   */
  @Can.Anyone()
  @Get('unread-count')
  async getUnreadCount(@CurrentUser() user: AuthenticatedUserContext) {
    return this.notificationService.getUnreadCount(user.id);
  }

  /**
   * 3. Mark single notification as read
   */
  @Can.Anyone()
  @Patch(':id/read')
  async markAsRead(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.notificationService.markAsRead(user.id, id);
  }

  /**
   * 4. Mark all notifications as read
   */
  @Can.Anyone()
  @Patch('mark-all-read')
  async markAllAsRead(@CurrentUser() user: AuthenticatedUserContext) {
    return this.notificationService.markAllAsRead(user.id);
  }

  /**
   * 5. Delete a notification
   */
  @Can.Anyone()
  @Delete(':id')
  async deleteNotification(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('id') id: string,
  ) {
    return this.notificationService.deleteNotification(user.id, id);
  }
}

