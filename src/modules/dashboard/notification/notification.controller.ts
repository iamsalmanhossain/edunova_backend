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
}
