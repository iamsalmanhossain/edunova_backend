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

  /**
   * Admin: Create a new app link release.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateAppLinkDto) {
    return this.appLinkService.create(dto);
  }

  /**
   * Admin: List all app links.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get()
  async findAll(@Query() query: QueryAppLinkDto) {
    return this.appLinkService.findAll(query);
  }

  /**
   * Admin: Get a single app link by ID.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.appLinkService.findOne(id);
  }

  /**
   * Admin: Update an app link by ID.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppLinkDto,
  ) {
    return this.appLinkService.update(id, dto);
  }

  /**
   * Admin: Delete an app link by ID.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.appLinkService.remove(id);
  }
}
