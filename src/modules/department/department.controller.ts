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
import { DepartmentService } from './department.service.js';
import { CreateDepartmentDto } from './dto/create-department.dto.js';
import { UpdateDepartmentDto } from './dto/update-department.dto.js';
import { QueryDepartmentDto } from './dto/query-department.dto.js';
import { AssignDepartmentDto } from './dto/assign-department.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';

@Controller('departments')
export class DepartmentController {
  constructor(private readonly departmentService: DepartmentService) {}

  /**
   * Super Admin creates a Master Department globally
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateDepartmentDto) {
    return this.departmentService.create(dto);
  }

  /**
   * List departments. If ?instituteId=UUID is passed, returns only departments of that institute.
   */
  @Public()
  @Get()
  async findAll(@Query() query: QueryDepartmentDto) {
    return this.departmentService.findAll(query);
  }

  @Public()
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.departmentService.findOne(id);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    return this.departmentService.update(id, dto);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.departmentService.remove(id);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  async restore(@Param('id') id: string) {
    return this.departmentService.restore(id);
  }

  /**
   * Assign a department to an institute (e.g. Dhaka Polytechnic offers CST)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('institutes/:instituteId/assign')
  @HttpCode(HttpStatus.CREATED)
  async assignToInstitute(
    @Param('instituteId') instituteId: string,
    @Body() dto: AssignDepartmentDto,
  ) {
    return this.departmentService.assignToInstitute(instituteId, dto.departmentId);
  }

  /**
   * Remove a department from an institute
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('institutes/:instituteId/remove/:departmentId')
  @HttpCode(HttpStatus.OK)
  async removeFromInstitute(
    @Param('instituteId') instituteId: string,
    @Param('departmentId') departmentId: string,
  ) {
    return this.departmentService.removeFromInstitute(instituteId, departmentId);
  }
}
