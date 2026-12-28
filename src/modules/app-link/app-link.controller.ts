import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import { AppLinkService } from './app-link.service.js';
import { CreateAppLinkDto } from './dto/create-app-link.dto.js';
import { UpdateAppLinkDto } from './dto/update-app-link.dto.js';
import { QueryAppLinkDto } from './dto/query-app-link.dto.js';

@Controller('app-links')
export class AppLinkController {
  constructor(private readonly appLinkService: AppLinkService) {}

  /**
   * Public endpoint for the frontend Download button (returns latest active link + versionName).
   */
  @Public()
  @Get('latest')
  async getLatest(@Query('platform') platform?: string) {
    return this.appLinkService.getLatest(platform);
  }

}
