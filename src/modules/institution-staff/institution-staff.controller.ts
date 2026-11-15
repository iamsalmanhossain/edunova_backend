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
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InstitutionStaffService } from './institution-staff.service.js';
import { CreateInstitutionStaffDto } from './dto/create-institution-staff.dto.js';
import { UpdateInstitutionStaffDto } from './dto/update-institution-staff.dto.js';
import { QueryInstitutionStaffDto } from './dto/query-institution-staff.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';

@Controller('institution-staff')
export class InstitutionStaffController {
  constructor(private readonly staffService: InstitutionStaffService) {}

  /**
   * Public directory of institutional staff members.
   * Supports filtering by institute, department, shift, role, search query.
   */
  @Public()
  @Get()
  async findAll(@Query() query: QueryInstitutionStaffDto) {
    return this.staffService.findAll(query, true);
  }

  /**
   * Admin-only directory query with options to view unlisted or soft-deleted staff.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('admin/all')
  async findAllAdmin(@Query() query: QueryInstitutionStaffDto) {
    return this.staffService.findAll(query, false);
  }

  /**
   * Public retrieval of a single staff member profile.
   */
  @Public()
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.staffService.findOne(id, true);
  }

  /**
   * Admin creates a new staff profile.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateInstitutionStaffDto) {
    return this.staffService.create(dto);
  }

  /**
   * Admin updates an existing staff profile.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInstitutionStaffDto,
  ) {
    return this.staffService.update(id, dto);
  }

  /**
   * Admin performs soft-deletion of a staff record.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.staffService.softDelete(id);
  }

  /**
   * Admin restores a soft-deleted staff record.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  async restore(@Param('id') id: string) {
    return this.staffService.restore(id);
  }

  /**
   * Admin triggers automatic synchronization of all registered teachers.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('sync-teachers')
  @HttpCode(HttpStatus.OK)
  async syncTeachers(@Query('instituteId') instituteId?: string) {
    return this.staffService.syncTeachers(instituteId);
  }
}
