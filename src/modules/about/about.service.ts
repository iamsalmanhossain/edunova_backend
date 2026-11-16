import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { UploaderService } from '../uploader/uploader.service.js';
import { CreateAboutDto } from './dto/create-about.dto.js';
import { UpdateAboutDto } from './dto/update-about.dto.js';
import { QueryAboutDto } from './dto/query-about.dto.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

export interface AboutUploadFiles {
  readme?: Express.Multer.File[];
  banner?: Express.Multer.File[];
  images?: Express.Multer.File[];
}

@Injectable()
export class AboutService {
  private readonly logger = new Logger(AboutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploaderService: UploaderService,
  ) {}

  /**
   * Public retrieval of the primary About section (default: slug = 'main')
   */
  async getPublicAbout(query: QueryAboutDto) {
    let instituteId = query.instituteId;

    if (!instituteId) {
      const activeInstitute = await this.prisma.institute.findFirst({
        where: { isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (!activeInstitute) {
        throw new NotFoundException('No active institute found');
      }
      instituteId = activeInstitute.id;
    }

    const slug = (query.slug || 'main').trim().toLowerCase();

    const about = await this.prisma.instituteAbout.findFirst({
      where: {
        instituteId,
        slug,
        isPublished: true,
        deletedAt: null,
      },
      include: {
        institute: {
          select: {
            id: true,
            name: true,
            code: true,
            division: true,
            district: true,
            address: true,
            website: true,
          },
        },
      },
    });

    if (!about) {
      throw new NotFoundException(
        `About information for institute [${instituteId}] with slug '${slug}' was not found.`,
      );
    }

    return about;
  }

  /**
   * Paginated list of About entries (Public or Admin)
   */
  async findAll(query: QueryAboutDto, isPublic = true) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(50, Math.max(1, query.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.InstituteAboutWhereInput = {
      ...(isPublic || !query.includeDeleted ? { deletedAt: null } : {}),
      ...(isPublic ? { isPublished: true } : {}),
    };

    if (query.instituteId) {
      where.instituteId = query.instituteId;
    }

    if (query.slug) {
      where.slug = query.slug.trim().toLowerCase();
    }

    if (!isPublic && query.isPublished !== undefined) {
      where.isPublished = query.isPublished;
    }

    const [total, items] = await Promise.all([
      this.prisma.instituteAbout.count({ where }),
      this.prisma.instituteAbout.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          institute: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Find single About entry by ID
   */
  async findById(id: string, isPublic = true) {
    const about = await this.prisma.instituteAbout.findUnique({
      where: { id },
      include: {
        institute: {
          select: {
            id: true,
            name: true,
            code: true,
            division: true,
            district: true,
            address: true,
            website: true,
          },
        },
      },
    });

    if (!about || (isPublic && (about.deletedAt || !about.isPublished))) {
      throw new NotFoundException('About entry not found');
    }

    return about;
  }

  /**
   * Create an About entry (Admin only)
   * Supports:
   * - Markdown via README.md file upload OR direct text
   * - Banner image file upload OR URL
   * - Gallery image files upload OR URLs
   */
  async create(
    dto: CreateAboutDto,
    files?: AboutUploadFiles,
    userContext?: AuthenticatedUserContext,
  ) {
    let instituteId = dto.instituteId || userContext?.instituteId;

    if (!instituteId) {
      const activeInstitute = await this.prisma.institute.findFirst({
        where: { isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (!activeInstitute) {
        throw new BadRequestException('No active institute found');
      }
      instituteId = activeInstitute.id;
    }

    const institute = await this.prisma.institute.findUnique({
      where: { id: instituteId },
    });
    if (!institute || !institute.isActive || institute.deletedAt) {
      throw new BadRequestException('Selected institute does not exist or is inactive');
    }

    const slug = (dto.slug || 'main').trim().toLowerCase();

    // 1. Process README / Markdown file if provided
    let content = dto.content?.trim() || '';
    let markdownFile: string | null = null;

    if (files?.readme?.[0]) {
      const readmeFile = files.readme[0];
      markdownFile = readmeFile.originalname;
      content = readmeFile.buffer.toString('utf-8').trim();
    }

    if (!content) {
      throw new BadRequestException(
        'About content is required. Please provide markdown content in the body or upload a README.md file.',
      );
    }

    // 2. Process Banner image upload if provided
    let bannerUrl = dto.bannerUrl?.trim() || null;
    if (files?.banner?.[0]) {
      const uploadRes = await this.uploaderService.uploadFile(
        files.banner[0],
        'edunova_about/banners',
      );
      bannerUrl = uploadRes.secureUrl;
    }

    // 3. Process Gallery images if provided
    const images: string[] = Array.isArray(dto.images) ? [...dto.images] : [];
    if (files?.images && files.images.length > 0) {
      const uploadPromises = files.images.map((img) =>
        this.uploaderService.uploadFile(img, 'edunova_about/gallery'),
      );
      const results = await Promise.all(uploadPromises);
      for (const res of results) {
        images.push(res.secureUrl);
      }
    }

    // 4. Check for existing record with same instituteId & slug
    const existing = await this.prisma.instituteAbout.findUnique({
      where: {
        instituteId_slug: {
          instituteId,
          slug,
        },
      },
    });

    if (existing) {
      if (existing.deletedAt) {
        // Restore and overwrite previously soft-deleted record
        return this.prisma.instituteAbout.update({
          where: { id: existing.id },
          data: {
            title: dto.title.trim(),
            tagline: dto.tagline?.trim() || null,
            content,
            bannerUrl,
            images,
            mission: dto.mission?.trim() || null,
            vision: dto.vision?.trim() || null,
            history: dto.history?.trim() || null,
            markdownFile,
            isPublished: dto.isPublished ?? true,
            deletedAt: null,
          },
          include: {
            institute: { select: { id: true, name: true, code: true } },
          },
        });
      }

      throw new ConflictException(
        `An About entry for this institute with slug '${slug}' already exists. Please update the existing entry.`,
      );
    }

    return this.prisma.instituteAbout.create({
      data: {
        instituteId,
        slug,
        title: dto.title.trim(),
        tagline: dto.tagline?.trim() || null,
        content,
        bannerUrl,
        images,
        mission: dto.mission?.trim() || null,
        vision: dto.vision?.trim() || null,
        history: dto.history?.trim() || null,
        markdownFile,
        isPublished: dto.isPublished ?? true,
      },
      include: {
        institute: { select: { id: true, name: true, code: true } },
      },
    });
  }

  /**
   * Update an About entry (Admin only)
   */
  async update(id: string, dto: UpdateAboutDto, files?: AboutUploadFiles) {
    const existing = await this.prisma.instituteAbout.findUnique({
      where: { id },
    });
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('About entry not found');
    }

    // 1. Process README / Markdown file if provided
    let content = dto.content !== undefined ? dto.content.trim() : existing.content;
    let markdownFile = existing.markdownFile;

    if (files?.readme?.[0]) {
      const readmeFile = files.readme[0];
      markdownFile = readmeFile.originalname;
      content = readmeFile.buffer.toString('utf-8').trim();
    }

    // 2. Process Banner image upload if provided
    let bannerUrl = dto.bannerUrl !== undefined ? dto.bannerUrl : existing.bannerUrl;
    if (files?.banner?.[0]) {
      const uploadRes = await this.uploaderService.uploadFile(
        files.banner[0],
        'edunova_about/banners',
      );
      bannerUrl = uploadRes.secureUrl;
    }

    // 3. Process Gallery images
    let images = dto.images !== undefined ? [...dto.images] : [...existing.images];
    if (files?.images && files.images.length > 0) {
      const uploadPromises = files.images.map((img) =>
        this.uploaderService.uploadFile(img, 'edunova_about/gallery'),
      );
      const results = await Promise.all(uploadPromises);
      for (const res of results) {
        images.push(res.secureUrl);
      }
    }

    return this.prisma.instituteAbout.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.tagline !== undefined && { tagline: dto.tagline?.trim() || null }),
        content,
        bannerUrl,
        images,
        markdownFile,
        ...(dto.mission !== undefined && { mission: dto.mission?.trim() || null }),
        ...(dto.vision !== undefined && { vision: dto.vision?.trim() || null }),
        ...(dto.history !== undefined && { history: dto.history?.trim() || null }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      },
      include: {
        institute: { select: { id: true, name: true, code: true } },
      },
    });
  }

  /**
   * Soft delete an About entry
   */
  async softDelete(id: string) {
    const existing = await this.prisma.instituteAbout.findUnique({
      where: { id },
    });
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('About entry not found');
    }

    await this.prisma.instituteAbout.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return {
      success: true,
      message: 'About entry soft-deleted successfully',
      id,
    };
  }

  /**
   * Restore a soft-deleted About entry
   */
  async restore(id: string) {
    const existing = await this.prisma.instituteAbout.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('About entry not found');
    }

    return this.prisma.instituteAbout.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  /**
   * Helper utility: Parse markdown file and return extracted text
   */
  parseMarkdownFile(file: Express.Multer.File) {
    if (!file || !file.buffer) {
      throw new BadRequestException('No markdown file provided');
    }

    const content = file.buffer.toString('utf-8');
    return {
      filename: file.originalname,
      size: file.size,
      content,
    };
  }
}
