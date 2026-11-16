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
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import 'multer';
import { AboutService } from './about.service.js';
import type { AboutUploadFiles } from './about.service.js';
import { CreateAboutDto } from './dto/create-about.dto.js';
import { UpdateAboutDto } from './dto/update-about.dto.js';
import { QueryAboutDto } from './dto/query-about.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Controller('about')
export class AboutController {
  constructor(private readonly aboutService: AboutService) {}

  /**
   * Public retrieval of primary About content (Default: slug = 'main')
   */
  @Public()
  @Get()
  async getPublicAbout(@Query() query: QueryAboutDto) {
    return this.aboutService.getPublicAbout(query);
  }

  /**
   * Public or Admin list of all About entries/sections
   */
  @Public()
  @Get('all')
  async findAll(@Query() query: QueryAboutDto) {
    return this.aboutService.findAll(query, true);
  }

  /**
   * Admin-only retrieval of all About entries (including drafts and soft-deleted)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('admin/all')
  async findAllAdmin(@Query() query: QueryAboutDto) {
    return this.aboutService.findAll(query, false);
  }

  /**
   * Public retrieval of a single About entry by ID
   */
  @Public()
  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.aboutService.findById(id, true);
  }

  /**
   * Admin creates or registers About content.
   * Supports:
   * - Multipart README.md / .md file upload via field 'readme'
   * - Banner image file upload via field 'banner'
   * - Gallery images upload via field 'images' (up to 10 images)
   * - Direct markdown text & image URLs in body
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'readme', maxCount: 1 },
        { name: 'banner', maxCount: 1 },
        { name: 'images', maxCount: 10 },
      ],
      {
        limits: {
          fileSize: 25 * 1024 * 1024, // 25MB max per file
        },
      },
    ),
  )
  async create(
    @Body() dto: CreateAboutDto,
    @UploadedFiles() files: AboutUploadFiles,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.aboutService.create(dto, files, user);
  }

  /**
   * Admin updates an About entry.
   * Supports updating text, uploading new README.md, banner image, and gallery images.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'readme', maxCount: 1 },
        { name: 'banner', maxCount: 1 },
        { name: 'images', maxCount: 10 },
      ],
      {
        limits: {
          fileSize: 25 * 1024 * 1024,
        },
      },
    ),
  )
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateAboutDto,
    @UploadedFiles() files: AboutUploadFiles,
  ) {
    return this.aboutService.update(id, dto, files);
  }

  /**
   * Admin soft-deletes an About entry.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async softDelete(@Param('id') id: string) {
    return this.aboutService.softDelete(id);
  }

  /**
   * Admin restores a soft-deleted About entry.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  async restore(@Param('id') id: string) {
    return this.aboutService.restore(id);
  }

  /**
   * Helper endpoint: upload and extract markdown content from a README.md file
   * Useful for admin UI preview before saving.
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('upload-readme')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB max markdown file
      },
    }),
  )
  async uploadReadme(@UploadedFile() file: Express.Multer.File) {
    return this.aboutService.parseMarkdownFile(file);
  }
}
