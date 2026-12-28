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

}
