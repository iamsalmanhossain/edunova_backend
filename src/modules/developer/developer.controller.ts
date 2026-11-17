import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FileInterceptor } from '@nestjs/platform-express';
import 'multer';
import { DeveloperService } from './developer.service.js';
import { CreateDeveloperDto } from './dto/create-developer.dto.js';
import { UpdateDeveloperDto } from './dto/update-developer.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';

@Controller('developer')
export class DeveloperController {
  constructor(private readonly developerService: DeveloperService) {}

  /**
   * Public retrieval of primary developer profile
   */
  @Public()
  @Get()
  async getPublicDeveloper() {
    return this.developerService.getPublicDeveloper();
  }

  /**
   * Admin retrieval of developer profile
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('admin')
  async getAdminDeveloper() {
    return this.developerService.getAdminDeveloper();
  }

  /**
   * Admin create or upsert developer profile
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('avatar'))
  async upsertDeveloper(
    @Body() dto: CreateDeveloperDto,
    @UploadedFile() avatarFile?: Express.Multer.File,
  ) {
    return this.developerService.upsertDeveloper(dto, avatarFile);
  }

  /**
   * Admin update developer profile by ID
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  @UseInterceptors(FileInterceptor('avatar'))
  async updateDeveloper(
    @Param('id') id: string,
    @Body() dto: UpdateDeveloperDto,
    @UploadedFile() avatarFile?: Express.Multer.File,
  ) {
    return this.developerService.update(id, dto, avatarFile);
  }
}
