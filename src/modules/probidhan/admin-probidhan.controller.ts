import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import { ProbidhanService } from './probidhan.service.js';
import { CreateProbidhanDto } from './dto/create-probidhan.dto.js';

@Controller(['dashboard/admin/probidhan', 'admin/probidhan'])
export class AdminProbidhanController {
  constructor(private readonly probidhanService: ProbidhanService) {}

  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() admin: AuthenticatedUserContext,
    @Body() dto: CreateProbidhanDto,
    @Req() req: Request,
  ) {
    return this.probidhanService.create(dto, admin, req.ip, req.headers['user-agent']);
  }
}
