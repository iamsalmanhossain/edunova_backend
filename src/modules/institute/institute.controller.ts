import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { InstituteService } from './institute.service.js';
import { CreateInstituteDto } from './dto/create-institute.dto.js';
import { UpdateInstituteDto } from './dto/update-institute.dto.js';
import { QueryInstituteDto } from './dto/query-institute.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Controller('institutes')
export class InstituteController {
  constructor(private readonly instituteService: InstituteService) {}

  /**
   * Public list of institutes for registration dropdown, search, and filtering
   */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get()
  async findAll(@Query() query: QueryInstituteDto) {
    return this.instituteService.findAll(query);
  }

  /**
   * Public details of single institute
   */
  @Public()
  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.instituteService.findById(id);
  }

  /**
   * Create new institute (Admin only)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateInstituteDto,
    @CurrentUser() adminUser: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.instituteService.create(
      dto,
      adminUser.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * Update institute (Admin only)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInstituteDto,
    @CurrentUser() adminUser: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.instituteService.update(
      id,
      dto,
      adminUser.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * Delete institute (Admin only)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @CurrentUser() adminUser: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.instituteService.delete(
      id,
      adminUser.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * Restore soft-deleted institute (Admin only)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  async restore(
    @Param('id') id: string,
    @CurrentUser() adminUser: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.instituteService.restore(
      id,
      adminUser.id,
      req.ip,
      req.headers['user-agent'],
    );
  }
}
