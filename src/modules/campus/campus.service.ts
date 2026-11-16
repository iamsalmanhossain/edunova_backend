import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { UploaderService } from '../uploader/uploader.service.js';
import { CreateFacilityDto, UpdateFacilityDto } from './dto/facility.dto.js';
import {
  AddGalleryImagesDto,
  CreateGalleryDto,
  GalleryImageItem,
  UpdateGalleryDto,
} from './dto/gallery.dto.js';
import {
  CreateCampusLifeDto,
  UpdateCampusLifeDto,
} from './dto/campus-life.dto.js';
import { QueryCampusDto } from './dto/query-campus.dto.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

export interface GalleryUploadFiles {
  cover?: Express.Multer.File[];
  images?: Express.Multer.File[];
}

@Injectable()
export class CampusService {
  private readonly logger = new Logger(CampusService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploaderService: UploaderService,
  ) {}

  // ==========================================
  // HELPER: Resolve Default Institute
  // ==========================================
  private async resolveInstituteId(
    providedId?: string,
    user?: AuthenticatedUserContext,
  ): Promise<string> {
    if (providedId) return providedId;
    if (user?.instituteId) return user.instituteId;

    const institute = await this.prisma.institute.findFirst({
      where: { isActive: true, deletedAt: null },
      select: { id: true },
    });

    if (!institute) {
      throw new NotFoundException('No active institute found in the system');
    }
    return institute.id;
  }

  private generateSlug(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  // =========================================================================
  // 1. CAMPUS FACILITIES
  // =========================================================================

  /**
   * Public or Admin list of campus facilities
   */
  async findFacilities(query: QueryCampusDto, publicOnly: boolean = true) {
    const instituteId = await this.resolveInstituteId(query.instituteId);
    const where: Prisma.CampusFacilityWhereInput = {
      instituteId,
      ...(publicOnly ? { isPublished: true, deletedAt: null } : {}),
    };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (!publicOnly && query.isPublished !== undefined) {
      where.isPublished = query.isPublished;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, facilities] = await Promise.all([
      this.prisma.campusFacility.count({ where }),
      this.prisma.campusFacility.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      data: facilities,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single facility by ID or slug
   */
  async findFacilityById(idOrSlug: string, publicOnly: boolean = true) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        idOrSlug,
      );

    const where: Prisma.CampusFacilityWhereInput = isUuid
      ? { id: idOrSlug }
      : { slug: idOrSlug };

    if (publicOnly) {
      where.isPublished = true;
      where.deletedAt = null;
    }

    const facility = await this.prisma.campusFacility.findFirst({
      where,
      include: {
        institute: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    if (!facility) {
      throw new NotFoundException(`Campus facility '${idOrSlug}' not found`);
    }

    return facility;
  }

  /**
   * Admin creates a facility
   */
  async createFacility(
    dto: CreateFacilityDto,
    file?: Express.Multer.File,
    user?: AuthenticatedUserContext,
  ) {
    const instituteId = await this.resolveInstituteId(dto.instituteId, user);
    let imageUrl = dto.imageUrl;

    if (file) {
      const upload = await this.uploaderService.uploadFile(
        file,
        'edunova_facilities',
      );
      imageUrl = upload.secureUrl;
    }

    const slug = dto.slug ? this.generateSlug(dto.slug) : this.generateSlug(dto.title);

    return this.prisma.campusFacility.create({
      data: {
        instituteId,
        title: dto.title,
        slug: `${slug}-${Math.floor(1000 + Math.random() * 9000)}`,
        category: dto.category.toUpperCase(),
        description: dto.description,
        imageUrl,
        features: dto.features || [],
        order: dto.order ?? 0,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  /**
   * Admin updates a facility
   */
  async updateFacility(
    id: string,
    dto: UpdateFacilityDto,
    file?: Express.Multer.File,
  ) {
    const existing = await this.prisma.campusFacility.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Facility with ID ${id} not found`);
    }

    let imageUrl = dto.imageUrl ?? existing.imageUrl;
    if (file) {
      const upload = await this.uploaderService.uploadFile(
        file,
        'edunova_facilities',
      );
      imageUrl = upload.secureUrl;
    }

    return this.prisma.campusFacility.update({
      where: { id },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(dto.slug && { slug: this.generateSlug(dto.slug) }),
        ...(dto.category && { category: dto.category.toUpperCase() }),
        ...(dto.description && { description: dto.description }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...(dto.features !== undefined && { features: dto.features }),
        ...(dto.order !== undefined && { order: dto.order }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      },
    });
  }

  /**
   * Admin soft deletes a facility
   */
  async deleteFacility(id: string) {
    const existing = await this.prisma.campusFacility.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Facility with ID ${id} not found`);
    }

    await this.prisma.campusFacility.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: `Facility '${existing.title}' deleted successfully`, id };
  }

  /**
   * Admin restores a soft-deleted facility
   */
  async restoreFacility(id: string) {
    const existing = await this.prisma.campusFacility.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Facility with ID ${id} not found`);
    }

    return this.prisma.campusFacility.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  // =========================================================================
  // 2. PHOTO GALLERY (ALBUMS & MULTI-IMAGE MANAGEMENT)
  // =========================================================================

  /**
   * Public or Admin list of photo galleries/albums
   */
  async findGalleries(query: QueryCampusDto, publicOnly: boolean = true) {
    const instituteId = await this.resolveInstituteId(query.instituteId);
    const where: Prisma.CampusGalleryWhereInput = {
      instituteId,
      ...(publicOnly ? { isPublished: true, deletedAt: null } : {}),
    };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (!publicOnly && query.isPublished !== undefined) {
      where.isPublished = query.isPublished;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, galleries] = await Promise.all([
      this.prisma.campusGallery.count({ where }),
      this.prisma.campusGallery.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ order: 'asc' }, { eventDate: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      data: galleries,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single gallery album with all images
   */
  async findGalleryById(id: string, publicOnly: boolean = true) {
    const where: Prisma.CampusGalleryWhereInput = { id };
    if (publicOnly) {
      where.isPublished = true;
      where.deletedAt = null;
    }

    const gallery = await this.prisma.campusGallery.findFirst({
      where,
      include: {
        institute: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    if (!gallery) {
      throw new NotFoundException(`Gallery album with ID ${id} not found`);
    }

    return gallery;
  }

  /**
   * Admin creates a new gallery/album with multiple photos
   */
  async createGallery(
    dto: CreateGalleryDto,
    files?: GalleryUploadFiles,
    user?: AuthenticatedUserContext,
  ) {
    const instituteId = await this.resolveInstituteId(dto.instituteId, user);
    let coverImage = dto.coverImage;
    const images: GalleryImageItem[] = Array.isArray(dto.images)
      ? [...dto.images]
      : [];

    // Upload cover file if provided
    if (files?.cover && files.cover[0]) {
      const upload = await this.uploaderService.uploadFile(
        files.cover[0],
        'edunova_gallery',
      );
      coverImage = upload.secureUrl;
    }

    // Upload multiple image files if provided
    if (files?.images && files.images.length > 0) {
      for (let i = 0; i < files.images.length; i++) {
        const file = files.images[i];
        if (file) {
          const upload = await this.uploaderService.uploadFile(
            file,
            'edunova_gallery',
          );
          images.push({
            id: randomUUID(),
            url: upload.secureUrl,
            caption: file.originalname?.replace(/\.[^/.]+$/, '') || `Image ${i + 1}`,
            order: images.length + 1,
            uploadedAt: new Date().toISOString(),
          });
        }
      }
    }

    // If coverImage not provided, default to first image
    if (!coverImage && images.length > 0 && images[0]) {
      coverImage = images[0].url;
    }

    const slug = dto.slug
      ? this.generateSlug(dto.slug)
      : this.generateSlug(dto.title);

    return this.prisma.campusGallery.create({
      data: {
        instituteId,
        title: dto.title,
        slug: `${slug}-${Math.floor(1000 + Math.random() * 9000)}`,
        description: dto.description,
        category: (dto.category || 'GENERAL').toUpperCase(),
        coverImage,
        images: images as unknown as Prisma.InputJsonValue,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : new Date(),
        order: dto.order ?? 0,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  /**
   * Admin updates gallery album meta or appends new images
   */
  async updateGallery(
    id: string,
    dto: UpdateGalleryDto,
    files?: GalleryUploadFiles,
  ) {
    const existing = await this.prisma.campusGallery.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gallery with ID ${id} not found`);
    }

    let coverImage = dto.coverImage ?? existing.coverImage;
    if (files?.cover && files.cover[0]) {
      const upload = await this.uploaderService.uploadFile(
        files.cover[0],
        'edunova_gallery',
      );
      coverImage = upload.secureUrl;
    }

    // Existing images
    const currentImages = Array.isArray(existing.images)
      ? (existing.images as unknown as GalleryImageItem[])
      : [];

    let updatedImages: GalleryImageItem[] = dto.images
      ? [...dto.images]
      : [...currentImages];

    // Upload newly attached images
    if (files?.images && files.images.length > 0) {
      for (let i = 0; i < files.images.length; i++) {
        const file = files.images[i];
        if (file) {
          const upload = await this.uploaderService.uploadFile(
            file,
            'edunova_gallery',
          );
          updatedImages.push({
            id: randomUUID(),
            url: upload.secureUrl,
            caption: file.originalname?.replace(/\.[^/.]+$/, '') || `Image ${updatedImages.length + 1}`,
            order: updatedImages.length + 1,
            uploadedAt: new Date().toISOString(),
          });
        }
      }
    }

    if (!coverImage && updatedImages.length > 0 && updatedImages[0]) {
      coverImage = updatedImages[0].url;
    }

    return this.prisma.campusGallery.update({
      where: { id },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.category && { category: dto.category.toUpperCase() }),
        ...(coverImage !== undefined && { coverImage }),
        images: updatedImages as unknown as Prisma.InputJsonValue,
        ...(dto.eventDate && { eventDate: new Date(dto.eventDate) }),
        ...(dto.order !== undefined && { order: dto.order }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      },
    });
  }

  /**
   * Admin adds multiple images to an existing gallery album
   */
  async addImagesToGallery(
    galleryId: string,
    dto: AddGalleryImagesDto,
    files?: Express.Multer.File[],
  ) {
    const gallery = await this.prisma.campusGallery.findUnique({
      where: { id: galleryId },
    });
    if (!gallery) {
      throw new NotFoundException(`Gallery album ${galleryId} not found`);
    }

    const currentImages = Array.isArray(gallery.images)
      ? (gallery.images as unknown as GalleryImageItem[])
      : [];

    const newItems: GalleryImageItem[] = [];

    // Process file uploads
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file) {
          const upload = await this.uploaderService.uploadFile(
            file,
            'edunova_gallery',
          );
          const caption =
            dto.captions && dto.captions[i]
              ? dto.captions[i]
              : dto.caption ||
                file.originalname?.replace(/\.[^/.]+$/, '') ||
                `Image ${currentImages.length + newItems.length + 1}`;

          newItems.push({
            id: randomUUID(),
            url: upload.secureUrl,
            caption,
            order: currentImages.length + newItems.length + 1,
            uploadedAt: new Date().toISOString(),
          });
        }
      }
    }

    // Process direct URL inputs if provided
    if (dto.imageUrls && dto.imageUrls.length > 0) {
      for (let i = 0; i < dto.imageUrls.length; i++) {
        const url = dto.imageUrls[i];
        if (url) {
          const caption =
            dto.captions && dto.captions[i]
              ? dto.captions[i]
              : dto.caption || `Image ${currentImages.length + newItems.length + 1}`;

          newItems.push({
            id: randomUUID(),
            url,
            caption,
            order: currentImages.length + newItems.length + 1,
            uploadedAt: new Date().toISOString(),
          });
        }
      }
    }

    if (newItems.length === 0) {
      throw new BadRequestException('No valid images or files were provided to add');
    }

    const mergedImages = [...currentImages, ...newItems];
    const coverImage = gallery.coverImage || mergedImages[0]?.url;

    const updated = await this.prisma.campusGallery.update({
      where: { id: galleryId },
      data: {
        images: mergedImages as unknown as Prisma.InputJsonValue,
        coverImage,
      },
    });

    return {
      message: `Successfully added ${newItems.length} image(s) to gallery '${gallery.title}'`,
      addedImages: newItems,
      gallery: updated,
    };
  }

  /**
   * Admin removes a specific image from an album by imageId
   */
  async removeImageFromGallery(galleryId: string, imageId: string) {
    const gallery = await this.prisma.campusGallery.findUnique({
      where: { id: galleryId },
    });
    if (!gallery) {
      throw new NotFoundException(`Gallery album ${galleryId} not found`);
    }

    const currentImages = Array.isArray(gallery.images)
      ? (gallery.images as unknown as GalleryImageItem[])
      : [];

    const exists = currentImages.some((img) => img.id === imageId);
    if (!exists) {
      throw new NotFoundException(
        `Image with ID '${imageId}' was not found in gallery '${gallery.title}'`,
      );
    }

    const filteredImages = currentImages.filter((img) => img.id !== imageId);

    // If removed image was the cover, update to next available or null
    let coverImage = gallery.coverImage;
    const removedWasCover = currentImages.find((img) => img.id === imageId)?.url === gallery.coverImage;
    if (removedWasCover) {
      coverImage = filteredImages[0] ? filteredImages[0].url : null;
    }

    const updated = await this.prisma.campusGallery.update({
      where: { id: galleryId },
      data: {
        images: filteredImages as unknown as Prisma.InputJsonValue,
        coverImage,
      },
    });

    return {
      message: `Image '${imageId}' successfully removed from gallery '${gallery.title}'`,
      remainingCount: filteredImages.length,
      gallery: updated,
    };
  }

  /**
   * Admin soft deletes a gallery
   */
  async deleteGallery(id: string) {
    const existing = await this.prisma.campusGallery.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gallery with ID ${id} not found`);
    }

    await this.prisma.campusGallery.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: `Gallery '${existing.title}' deleted successfully`, id };
  }

  /**
   * Admin restores a soft-deleted gallery
   */
  async restoreGallery(id: string) {
    const existing = await this.prisma.campusGallery.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gallery with ID ${id} not found`);
    }

    return this.prisma.campusGallery.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  // =========================================================================
  // 3. CAMPUS LIFE (CLUBS, SOCIETIES, CO-CURRICULAR)
  // =========================================================================

  /**
   * Public or Admin list of campus life activities/clubs
   */
  async findCampusLife(query: QueryCampusDto, publicOnly: boolean = true) {
    const instituteId = await this.resolveInstituteId(query.instituteId);
    const where: Prisma.CampusLifeWhereInput = {
      instituteId,
      ...(publicOnly ? { isPublished: true, deletedAt: null } : {}),
    };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (!publicOnly && query.isPublished !== undefined) {
      where.isPublished = query.isPublished;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, items] = await Promise.all([
      this.prisma.campusLife.count({ where }),
      this.prisma.campusLife.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single campus life item by ID
   */
  async findCampusLifeById(id: string, publicOnly: boolean = true) {
    const where: Prisma.CampusLifeWhereInput = { id };
    if (publicOnly) {
      where.isPublished = true;
      where.deletedAt = null;
    }

    const item = await this.prisma.campusLife.findFirst({
      where,
      include: {
        institute: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    if (!item) {
      throw new NotFoundException(`Campus Life item with ID ${id} not found`);
    }

    return item;
  }

  /**
   * Admin creates a campus life activity/club
   */
  async createCampusLife(
    dto: CreateCampusLifeDto,
    file?: Express.Multer.File,
    user?: AuthenticatedUserContext,
  ) {
    const instituteId = await this.resolveInstituteId(dto.instituteId, user);
    let imageUrl = dto.imageUrl;

    if (file) {
      const upload = await this.uploaderService.uploadFile(
        file,
        'edunova_campus_life',
      );
      imageUrl = upload.secureUrl;
    }

    return this.prisma.campusLife.create({
      data: {
        instituteId,
        title: dto.title,
        category: (dto.category || 'CLUB').toUpperCase(),
        description: dto.description,
        imageUrl,
        activities: dto.activities || [],
        contactEmail: dto.contactEmail,
        order: dto.order ?? 0,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  /**
   * Admin updates a campus life activity/club
   */
  async updateCampusLife(
    id: string,
    dto: UpdateCampusLifeDto,
    file?: Express.Multer.File,
  ) {
    const existing = await this.prisma.campusLife.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Campus life item with ID ${id} not found`);
    }

    let imageUrl = dto.imageUrl ?? existing.imageUrl;
    if (file) {
      const upload = await this.uploaderService.uploadFile(
        file,
        'edunova_campus_life',
      );
      imageUrl = upload.secureUrl;
    }

    return this.prisma.campusLife.update({
      where: { id },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(dto.category && { category: dto.category.toUpperCase() }),
        ...(dto.description && { description: dto.description }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...(dto.activities !== undefined && { activities: dto.activities }),
        ...(dto.contactEmail !== undefined && { contactEmail: dto.contactEmail }),
        ...(dto.order !== undefined && { order: dto.order }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      },
    });
  }

  /**
   * Admin soft deletes a campus life activity/club
   */
  async deleteCampusLife(id: string) {
    const existing = await this.prisma.campusLife.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Campus life item with ID ${id} not found`);
    }

    await this.prisma.campusLife.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: `Campus Life item '${existing.title}' deleted successfully`, id };
  }

  /**
   * Admin restores a soft-deleted campus life activity/club
   */
  async restoreCampusLife(id: string) {
    const existing = await this.prisma.campusLife.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Campus life item with ID ${id} not found`);
    }

    return this.prisma.campusLife.update({
      where: { id },
      data: { deletedAt: null },
    });
  }
}
