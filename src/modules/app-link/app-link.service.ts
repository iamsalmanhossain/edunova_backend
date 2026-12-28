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

}
