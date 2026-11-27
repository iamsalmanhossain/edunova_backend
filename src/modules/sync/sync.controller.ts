import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';
import { SyncPullQueryDto } from './dto/sync-pull.dto.js';
import { SyncPushDto } from './dto/sync-push.dto.js';
import { SyncService } from './sync.service.js';

@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Can.Anyone()
  @Post('push')
  @HttpCode(HttpStatus.OK)
  async push(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: SyncPushDto,
  ) {
    return this.syncService.pushMutations(user, dto);
  }

  @Can.Anyone()
  @Get('pull')
  async pull(
    @CurrentUser() user: AuthenticatedUserContext,
    @Query() query: SyncPullQueryDto,
  ) {
    return this.syncService.pullChanges(user, query.since);
  }
}
