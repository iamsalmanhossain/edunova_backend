import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { CreateInstituteDto } from './dto/create-institute.dto.js';
import { UpdateInstituteDto } from './dto/update-institute.dto.js';
import { QueryInstituteDto } from './dto/query-institute.dto.js';

@Injectable()
export class InstituteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Find institutes with search, filtering by division/district, and pagination
   */
  async findAll(query: QueryInstituteDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {
      deletedAt: null,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.division) {
      where.division = { contains: query.division, mode: 'insensitive' };
    }

    if (query.district) {
      where.district = { contains: query.district, mode: 'insensitive' };
    }

    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.institute.count({ where }),
      this.prisma.institute.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              studentProfiles: true,
              teacherProfiles: true,
            },
          },
        },
      }),
    ]);

    return {
      success: true,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      data: items.map((inst) => ({
        id: inst.id,
        name: inst.name,
        code: inst.code,
        division: inst.division,
        district: inst.district,
        address: inst.address,
        website: inst.website,
        isActive: inst.isActive,
        createdAt: inst.createdAt,
        updatedAt: inst.updatedAt,
        studentCount: inst._count.studentProfiles,
        teacherCount: inst._count.teacherProfiles,
      })),
    };
  }

  /**
   * Find single institute by ID
   */
  async findById(id: string) {
    const institute = await this.prisma.institute.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            studentProfiles: true,
            teacherProfiles: true,
          },
        },
      },
    });

    if (!institute || institute.deletedAt) {
      throw new NotFoundException(`Institute with ID '${id}' not found`);
    }

    return {
      success: true,
      data: {
        ...institute,
        studentCount: institute._count.studentProfiles,
        teacherCount: institute._count.teacherProfiles,
      },
    };
  }

  /**
   * Create a new institute (Admin only)
   */
  async create(
    dto: CreateInstituteDto,
    actorId?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const name = dto.name.trim();
    const code = dto.code.trim().toUpperCase();

    // Check unique name and code
    const existing = await this.prisma.institute.findFirst({
      where: {
        OR: [
          { name: { equals: name, mode: 'insensitive' } },
          { code: { equals: code, mode: 'insensitive' } },
        ],
      },
    });

    if (existing) {
      if (existing.code.toUpperCase() === code) {
        throw new ConflictException(`An institute with code '${code}' already exists`);
      }
      throw new ConflictException(`An institute with name '${name}' already exists`);
    }

    const institute = await this.prisma.institute.create({
      data: {
        name,
        code,
        division: dto.division.trim(),
        district: dto.district.trim(),
        address: dto.address?.trim() || null,
        website: dto.website?.trim() || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    await this.auditService.logEvent({
      actorId,
      action: 'INSTITUTE_CREATED',
      entityType: 'Institute',
      entityId: institute.id,
      ipAddress,
      userAgent,
      metadata: { name: institute.name, code: institute.code },
    });

    return {
      success: true,
      message: 'Institute created successfully',
      data: institute,
    };
  }

  /**
   * Update existing institute (Admin only)
   */
  async update(
    id: string,
    dto: UpdateInstituteDto,
    actorId?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const institute = await this.prisma.institute.findUnique({ where: { id } });
    if (!institute) {
      throw new NotFoundException(`Institute with ID '${id}' not found`);
    }

    if (dto.code || dto.name) {
      const existing = await this.prisma.institute.findFirst({
        where: {
          id: { not: id },
          OR: [
            ...(dto.name ? [{ name: { equals: dto.name.trim(), mode: 'insensitive' as const } }] : []),
            ...(dto.code ? [{ code: { equals: dto.code.trim().toUpperCase(), mode: 'insensitive' as const } }] : []),
          ],
        },
      });

      if (existing) {
        throw new ConflictException('An institute with this name or code already exists');
      }
    }

    const updated = await this.prisma.institute.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.code && { code: dto.code.trim().toUpperCase() }),
        ...(dto.division && { division: dto.division.trim() }),
        ...(dto.district && { district: dto.district.trim() }),
        ...(dto.address !== undefined && { address: dto.address?.trim() || null }),
        ...(dto.website !== undefined && { website: dto.website?.trim() || null }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    await this.auditService.logEvent({
      actorId,
      action: 'INSTITUTE_UPDATED',
      entityType: 'Institute',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: { previous: institute, updated },
    });

    return {
      success: true,
      message: 'Institute updated successfully',
      data: updated,
    };
  }

  /**
   * Delete institute (Admin only; blocked if students or teachers are attached)
   */
  async delete(
    id: string,
    actorId?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const institute = await this.prisma.institute.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            studentProfiles: true,
            teacherProfiles: true,
          },
        },
      },
    });

    if (!institute || institute.deletedAt) {
      throw new NotFoundException(`Institute with ID '${id}' not found`);
    }

    if (institute._count.studentProfiles > 0 || institute._count.teacherProfiles > 0) {
      throw new BadRequestException(
        `Cannot delete institute: ${institute._count.studentProfiles} student(s) and ${institute._count.teacherProfiles} teacher(s) are registered under this institute. Deactivate the institute instead.`,
      );
    }

    await this.prisma.institute.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    await this.auditService.logEvent({
      actorId,
      action: 'INSTITUTE_SOFT_DELETED',
      entityType: 'Institute',
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: institute.name, code: institute.code },
    });

    return {
      success: true,
      message: 'Institute deleted successfully',
    };
  }

  async restore(
    id: string,
    actorId?: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const institute = await this.prisma.institute.findUnique({ where: { id } });
    if (!institute) {
      throw new NotFoundException(`Institute with ID '${id}' not found`);
    }
    if (!institute.deletedAt) {
      throw new ConflictException('Institute is not deleted');
    }

    const restored = await this.prisma.institute.update({
      where: { id },
      data: {
        deletedAt: null,
        isActive: true,
      },
    });

    await this.auditService.logEvent({
      actorId,
      action: 'INSTITUTE_RESTORED',
      entityType: 'Institute',
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: restored.name, code: restored.code },
    });

    return {
      success: true,
      message: 'Institute restored successfully',
      data: restored,
    };
  }
}
