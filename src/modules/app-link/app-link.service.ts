import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import type { CreateAppLinkDto } from './dto/create-app-link.dto.js';
import type { UpdateAppLinkDto } from './dto/update-app-link.dto.js';
import type { QueryAppLinkDto } from './dto/query-app-link.dto.js';

@Injectable()
export class AppLinkService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns the latest active app download link (for frontend download button).
   */
  async getLatest(platform = 'ANDROID') {
    const normalizedPlatform = platform.trim().toUpperCase();

    const latest =
      (await this.prisma.appLink.findFirst({
        where: { platform: normalizedPlatform, isActive: true, isLatest: true },
        orderBy: { updatedAt: 'desc' },
      })) ??
      (await this.prisma.appLink.findFirst({
        where: { platform: normalizedPlatform, isActive: true },
        orderBy: { createdAt: 'desc' },
      }));

    if (!latest) {
      throw new NotFoundException(
        `No active app download link found for platform [${normalizedPlatform}].`,
      );
    }

    return latest;
  }

  /**
   * Admin: create a new app link release.
   * When `isLatest` is true (default), previous latest flags for the same platform are cleared.
   */
  async create(dto: CreateAppLinkDto) {
    const platform = (dto.platform || 'ANDROID').trim().toUpperCase();
    const isLatest = dto.isLatest ?? true;
    const isActive = dto.isActive ?? true;

    return this.prisma.$transaction(async (tx) => {
      if (isLatest) {
        await tx.appLink.updateMany({
          where: { platform, isLatest: true },
          data: { isLatest: false },
        });
      }

      return tx.appLink.create({
        data: {
          versionName: dto.versionName.trim(),
          downloadUrl: dto.downloadUrl.trim(),
          platform,
          releaseNotes: dto.releaseNotes?.trim() || null,
          isLatest,
          isActive,
        },
      });
    });
  }

  /**
   * Admin: list all app links with optional filtering and pagination.
   */
  async findAll(query: QueryAppLinkDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AppLinkWhereInput = {};
    if (query.platform) {
      where.platform = query.platform.trim().toUpperCase();
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [total, data] = await Promise.all([
      this.prisma.appLink.count({ where }),
      this.prisma.appLink.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isLatest: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    return {
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      data,
    };
  }

  /**
   * Admin: fetch a single app link record by ID.
   */
  async findOne(id: string) {
    const record = await this.prisma.appLink.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException(`App link with ID [${id}] not found.`);
    }
    return record;
  }

  /**
   * Admin: update an existing app link record.
   */
  async update(id: string, dto: UpdateAppLinkDto) {
    const existing = await this.findOne(id);
    const nextPlatform = (dto.platform ?? existing.platform).trim().toUpperCase();

    return this.prisma.$transaction(async (tx) => {
      if (dto.isLatest === true) {
        await tx.appLink.updateMany({
          where: { platform: nextPlatform, isLatest: true, id: { not: id } },
          data: { isLatest: false },
        });
      }

      return tx.appLink.update({
        where: { id },
        data: {
          ...(dto.versionName !== undefined && { versionName: dto.versionName.trim() }),
          ...(dto.downloadUrl !== undefined && { downloadUrl: dto.downloadUrl.trim() }),
          ...(dto.platform !== undefined && { platform: nextPlatform }),
          ...(dto.releaseNotes !== undefined && {
            releaseNotes: dto.releaseNotes ? dto.releaseNotes.trim() : null,
          }),
          ...(dto.isLatest !== undefined && { isLatest: dto.isLatest }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });
    });
  }

  /**
   * Admin: delete an app link record by ID.
   */
  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.appLink.delete({ where: { id } });
    return { message: 'App link deleted successfully.' };
  }
}
