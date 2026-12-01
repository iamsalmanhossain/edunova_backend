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
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import { ProbidhanService } from './probidhan.service.js';
import { CreateProbidhanDto } from './dto/create-probidhan.dto.js';
import { UpdateProbidhanDto } from './dto/update-probidhan.dto.js';

/**
 * Admin endpoints for managing Probidhan regulations and semester weightages.
 */
@Controller(['dashboard/admin/probidhan', 'admin/probidhan'])
export class AdminProbidhanController {
  constructor(private readonly probidhanService: ProbidhanService) {}

  @Can(AdminPolicy, 'manageUsers')
  @Get()
  async findAllForAdmin() {
    return this.probidhanService.findAllForAdmin();
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Body() dto: CreateProbidhanDto,
    @Req() req: Request,
  ) {
    return this.probidhanService.create(
      dto,
      admin,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Body() dto: UpdateProbidhanDto,
    @Req() req: Request,
  ) {
    return this.probidhanService.update(
      id,
      dto,
      admin,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.probidhanService.remove(
      id,
      admin,
      req.ip,
      req.headers['user-agent'],
    );
  }
}
