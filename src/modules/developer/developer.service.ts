import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { UploaderService } from '../uploader/uploader.service.js';
import { CreateDeveloperDto } from './dto/create-developer.dto.js';
import { UpdateDeveloperDto } from './dto/update-developer.dto.js';

@Injectable()
export class DeveloperService {
  private readonly logger = new Logger(DeveloperService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploaderService: UploaderService,
  ) {}

  /**
   * Public retrieval of developer profile
   */
  async getPublicDeveloper() {
    const developer = await this.prisma.developer.findFirst({
      where: {
        isPublished: true,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!developer) {
      // Fallback default profile if not yet seeded
      return {
        id: 'dev-primary',
        name: 'Md Salman Hossain',
        title: 'Full Stack Developer & Systems Architect',
        tagline: 'Next.js 16 Architect • NestJS Specialist • Enterprise Full Stack Engineer',
        bio: 'EduNova was conceptualized, designed, and architected by Md Salman Hossain to modernize the Bangladesh polytechnic academic ecosystem.',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop',
        skills: [
          'Next.js 16 (App Router)',
          'TypeScript',
          'NestJS',
          'PostgreSQL',
          'Prisma ORM',
          'Tailwind CSS',
          'Zustand',
          'Docker & Cloud Architecture',
        ],
        githubUrl: 'https://github.com/salman-hossain',
        linkedinUrl: 'https://linkedin.com/in/salman-hossain',
        portfolioUrl: 'https://salmanhossain.dev',
        email: 'contact@salmanhossain.dev',
        phone: '+880 1711-100001',
        location: 'Dhaka / Kishoreganj, Bangladesh',
        isAvailableForHire: true,
        isPublished: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    return developer;
  }

  /**
   * Admin retrieval of developer profile (including un-published)
   */
  async getAdminDeveloper() {
    const developer = await this.prisma.developer.findFirst({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!developer) {
      return this.getPublicDeveloper();
    }

    return developer;
  }

  /**
   * Admin upsert developer profile
   */
  async upsertDeveloper(dto: CreateDeveloperDto, avatarFile?: Express.Multer.File) {
    let avatarUrl = dto.avatarUrl;

    if (avatarFile) {
      const uploadRes = await this.uploaderService.uploadFile(
        avatarFile,
        'edunova_developer',
      );
      avatarUrl = uploadRes.secureUrl;
    }

    const existing = await this.prisma.developer.findFirst({
      where: { deletedAt: null },
    });

    if (existing) {
      return this.prisma.developer.update({
        where: { id: existing.id },
        data: {
          name: dto.name,
          title: dto.title,
          tagline: dto.tagline,
          bio: dto.bio,
          avatarUrl: avatarUrl ?? existing.avatarUrl,
          skills: dto.skills ?? existing.skills,
          githubUrl: dto.githubUrl,
          linkedinUrl: dto.linkedinUrl,
          portfolioUrl: dto.portfolioUrl,
          email: dto.email,
          phone: dto.phone,
          location: dto.location,
          isAvailableForHire: dto.isAvailableForHire ?? existing.isAvailableForHire,
          isPublished: dto.isPublished ?? existing.isPublished,
        },
      });
    }

    return this.prisma.developer.create({
      data: {
        name: dto.name,
        title: dto.title,
        tagline: dto.tagline,
        bio: dto.bio,
        avatarUrl,
        skills: dto.skills ?? [],
        githubUrl: dto.githubUrl,
        linkedinUrl: dto.linkedinUrl,
        portfolioUrl: dto.portfolioUrl,
        email: dto.email,
        phone: dto.phone,
        location: dto.location,
        isAvailableForHire: dto.isAvailableForHire ?? true,
        isPublished: dto.isPublished ?? true,
      },
    });
  }

  /**
   * Update developer by ID
   */
  async update(id: string, dto: UpdateDeveloperDto, avatarFile?: Express.Multer.File) {
    const existing = await this.prisma.developer.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Developer with ID ${id} not found`);
    }

    let avatarUrl = dto.avatarUrl ?? existing.avatarUrl;

    if (avatarFile) {
      const uploadRes = await this.uploaderService.uploadFile(
        avatarFile,
        'edunova_developer',
      );
      avatarUrl = uploadRes.secureUrl;
    }

    return this.prisma.developer.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.title && { title: dto.title }),
        ...(dto.tagline !== undefined && { tagline: dto.tagline }),
        ...(dto.bio && { bio: dto.bio }),
        ...(avatarUrl && { avatarUrl }),
        ...(dto.skills && { skills: dto.skills }),
        ...(dto.githubUrl !== undefined && { githubUrl: dto.githubUrl }),
        ...(dto.linkedinUrl !== undefined && { linkedinUrl: dto.linkedinUrl }),
        ...(dto.portfolioUrl !== undefined && { portfolioUrl: dto.portfolioUrl }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.location !== undefined && { location: dto.location }),
        ...(dto.isAvailableForHire !== undefined && { isAvailableForHire: dto.isAvailableForHire }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      },
    });
  }
}
