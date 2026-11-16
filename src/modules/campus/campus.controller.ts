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
  FilesInterceptor,
} from '@nestjs/platform-express';
import 'multer';
import { CampusService } from './campus.service.js';
import type { GalleryUploadFiles } from './campus.service.js';
import {
  CreateFacilityDto,
  UpdateFacilityDto,
} from './dto/facility.dto.js';
import {
  AddGalleryImagesDto,
  CreateGalleryDto,
  UpdateGalleryDto,
} from './dto/gallery.dto.js';
import {
  CreateCampusLifeDto,
  UpdateCampusLifeDto,
} from './dto/campus-life.dto.js';
import { QueryCampusDto } from './dto/query-campus.dto.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Controller('campus')
export class CampusController {
  constructor(private readonly campusService: CampusService) {}

  // =========================================================================
  // 1. CAMPUS FACILITIES
  // =========================================================================

  /**
   * Public: List campus facilities
   */
  @Public()
  @Get('facilities')
  async getFacilities(@Query() query: QueryCampusDto) {
    return this.campusService.findFacilities(query, true);
  }

  /**
   * Admin: List all campus facilities (including drafts and inactive)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('facilities/admin/all')
  async getFacilitiesAdmin(@Query() query: QueryCampusDto) {
    return this.campusService.findFacilities(query, false);
  }

  /**
   * Public: Get single facility by ID or slug
   */
  @Public()
  @Get('facilities/:id')
  async getFacilityById(@Param('id') id: string) {
    return this.campusService.findFacilityById(id, true);
  }

  /**
   * Admin: Create a facility (supports multipart image upload)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('facilities')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async createFacility(
    @Body() dto: CreateFacilityDto,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.campusService.createFacility(dto, file, user);
  }

  /**
   * Admin: Update a facility
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch('facilities/:id')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async updateFacility(
    @Param('id') id: string,
    @Body() dto: UpdateFacilityDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.campusService.updateFacility(id, dto, file);
  }

  /**
   * Admin: Soft-delete a facility
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('facilities/:id')
  @HttpCode(HttpStatus.OK)
  async deleteFacility(@Param('id') id: string) {
    return this.campusService.deleteFacility(id);
  }

  /**
   * Admin: Restore a soft-deleted facility
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('facilities/:id/restore')
  @HttpCode(HttpStatus.OK)
  async restoreFacility(@Param('id') id: string) {
    return this.campusService.restoreFacility(id);
  }

  // =========================================================================
  // 2. PHOTO GALLERY (ALBUMS & IMAGES)
  // =========================================================================

  /**
   * Public: List photo gallery albums
   */
  @Public()
  @Get('gallery')
  async getGalleries(@Query() query: QueryCampusDto) {
    return this.campusService.findGalleries(query, true);
  }

  /**
   * Admin: List all galleries (including unpublished)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('gallery/admin/all')
  async getGalleriesAdmin(@Query() query: QueryCampusDto) {
    return this.campusService.findGalleries(query, false);
  }

  /**
   * Public: Get a single gallery album with all its images
   */
  @Public()
  @Get('gallery/:id')
  async getGalleryById(@Param('id') id: string) {
    return this.campusService.findGalleryById(id, true);
  }

  /**
   * Admin: Create a new gallery album (supports cover image and multiple initial images)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('gallery')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'cover', maxCount: 1 },
        { name: 'images', maxCount: 30 },
      ],
      {
        limits: { fileSize: 20 * 1024 * 1024 },
      },
    ),
  )
  async createGallery(
    @Body() dto: CreateGalleryDto,
    @UploadedFiles() files: GalleryUploadFiles,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.campusService.createGallery(dto, files, user);
  }

  /**
   * Admin: Update gallery album meta
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch('gallery/:id')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'cover', maxCount: 1 },
        { name: 'images', maxCount: 30 },
      ],
      {
        limits: { fileSize: 20 * 1024 * 1024 },
      },
    ),
  )
  async updateGallery(
    @Param('id') id: string,
    @Body() dto: UpdateGalleryDto,
    @UploadedFiles() files: GalleryUploadFiles,
  ) {
    return this.campusService.updateGallery(id, dto, files);
  }

  /**
   * Admin: Add more images to an existing gallery album
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('gallery/:id/images')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FilesInterceptor('images', 30, {
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  async addImagesToGallery(
    @Param('id') id: string,
    @Body() dto: AddGalleryImagesDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.campusService.addImagesToGallery(id, dto, files);
  }

  /**
   * Admin: Remove a specific image from a gallery album
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('gallery/:id/images/:imageId')
  @HttpCode(HttpStatus.OK)
  async removeImageFromGallery(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
  ) {
    return this.campusService.removeImageFromGallery(id, imageId);
  }

  /**
   * Admin: Soft-delete an entire gallery album
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('gallery/:id')
  @HttpCode(HttpStatus.OK)
  async deleteGallery(@Param('id') id: string) {
    return this.campusService.deleteGallery(id);
  }

  /**
   * Admin: Restore a soft-deleted gallery album
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('gallery/:id/restore')
  @HttpCode(HttpStatus.OK)
  async restoreGallery(@Param('id') id: string) {
    return this.campusService.restoreGallery(id);
  }

  // =========================================================================
  // 3. CAMPUS LIFE (CLUBS & ACTIVITIES)
  // =========================================================================

  /**
   * Public: List campus life clubs and activities
   */
  @Public()
  @Get('life')
  async getCampusLife(@Query() query: QueryCampusDto) {
    return this.campusService.findCampusLife(query, true);
  }

  /**
   * Admin: List all campus life items (including drafts)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Get('life/admin/all')
  async getCampusLifeAdmin(@Query() query: QueryCampusDto) {
    return this.campusService.findCampusLife(query, false);
  }

  /**
   * Public: Get single campus life item by ID
   */
  @Public()
  @Get('life/:id')
  async getCampusLifeById(@Param('id') id: string) {
    return this.campusService.findCampusLifeById(id, true);
  }

  /**
   * Admin: Create a campus life item (club, society, or event)
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('life')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async createCampusLife(
    @Body() dto: CreateCampusLifeDto,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.campusService.createCampusLife(dto, file, user);
  }

  /**
   * Admin: Update a campus life item
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch('life/:id')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async updateCampusLife(
    @Param('id') id: string,
    @Body() dto: UpdateCampusLifeDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.campusService.updateCampusLife(id, dto, file);
  }

  /**
   * Admin: Soft-delete a campus life item
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('life/:id')
  @HttpCode(HttpStatus.OK)
  async deleteCampusLife(@Param('id') id: string) {
    return this.campusService.deleteCampusLife(id);
  }

  /**
   * Admin: Restore a soft-deleted campus life item
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('life/:id/restore')
  @HttpCode(HttpStatus.OK)
  async restoreCampusLife(@Param('id') id: string) {
    return this.campusService.restoreCampusLife(id);
  }
}
