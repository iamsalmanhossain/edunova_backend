import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InstitutionStaffRole, Prisma, StaffSource } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { CreateInstitutionStaffDto } from './dto/create-institution-staff.dto.js';
import { UpdateInstitutionStaffDto } from './dto/update-institution-staff.dto.js';
import { QueryInstitutionStaffDto } from './dto/query-institution-staff.dto.js';

export function mapTeacherDesignationToRole(
  designation?: string | null,
): InstitutionStaffRole {
  if (!designation) return InstitutionStaffRole.INSTRUCTOR;
  const lower = designation.toLowerCase();
  if (lower.includes('principal') || lower.includes('অধ্যক্ষ')) {
    return InstitutionStaffRole.PRINCIPAL;
  }
  if (lower.includes('chief') || lower.includes('প্রধান')) {
    return InstitutionStaffRole.CHIEF_INSTRUCTOR;
  }
  if (lower.includes('junior') || lower.includes('জুনিয়র')) {
    return InstitutionStaffRole.JUNIOR_INSTRUCTOR;
  }
  return InstitutionStaffRole.INSTRUCTOR;
}

@Injectable()
export class InstitutionStaffService {
  private readonly logger = new Logger(InstitutionStaffService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Public or Admin list with full filtering:
   * Filter by institute, department, shift, staff role, search keyword, publication status.
   */
  async findAll(query: QueryInstitutionStaffDto, isPublic = true) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.InstitutionStaffWhereInput = {
      ...(isPublic || !query.includeDeleted ? { deletedAt: null } : {}),
      ...(isPublic ? { isPublished: true } : {}),
    };

    if (query.instituteId) {
      where.instituteId = query.instituteId;
    }

    if (query.departmentId) {
      where.departmentId = query.departmentId;
    }

    if (query.shift) {
      where.shift = query.shift;
    }

    if (query.role) {
      where.role = query.role;
    }

    if (!isPublic && query.isPublished !== undefined) {
      where.isPublished = query.isPublished;
    }

    if (query.search && query.search.trim()) {
      const search = query.search.trim();
      where.OR = [
        { designation: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { department: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.institutionStaff.count({ where }),
      this.prisma.institutionStaff.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { displayOrder: 'asc' },
          { role: 'asc' },
          { createdAt: 'desc' },
        ],
        include: {
          institute: {
            select: { id: true, name: true, code: true },
          },
          department: {
            select: { id: true, name: true, code: true },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              avatarUrl: true,
              status: true,
            },
          },
        },
      }),
    ]);

    // Format output so frontend receives resolved name, email, phone, avatarUrl seamlessly
    const data = items.map((item) => ({
      ...item,
      resolvedName: item.user?.name || item.name || 'Unnamed Staff',
      resolvedEmail: item.user?.email || item.email || null,
      resolvedPhone: item.user?.phone || item.phone || null,
      resolvedAvatarUrl: item.user?.avatarUrl || item.avatarUrl || null,
    }));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Find single staff member by ID
   */
  async findOne(id: string, isPublic = true) {
    const staff = await this.prisma.institutionStaff.findUnique({
      where: { id },
      include: {
        institute: {
          select: { id: true, name: true, code: true },
        },
        department: {
          select: { id: true, name: true, code: true },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
            status: true,
          },
        },
      },
    });

    if (!staff || (isPublic && (staff.deletedAt || !staff.isPublished))) {
      throw new NotFoundException('Staff record not found');
    }

    return {
      ...staff,
      resolvedName: staff.user?.name || staff.name || 'Unnamed Staff',
      resolvedEmail: staff.user?.email || staff.email || null,
      resolvedPhone: staff.user?.phone || staff.phone || null,
      resolvedAvatarUrl: staff.user?.avatarUrl || staff.avatarUrl || null,
    };
  }

  /**
   * Admin creates a staff record
   */
  async create(dto: CreateInstitutionStaffDto) {
    // 1. Verify institute
    const institute = await this.prisma.institute.findUnique({
      where: { id: dto.instituteId },
    });
    if (!institute || !institute.isActive) {
      throw new BadRequestException(
        'Selected institute does not exist or is inactive',
      );
    }

    // 2. Verify department if provided
    if (dto.departmentId) {
      const dept = await this.prisma.department.findUnique({
        where: { id: dto.departmentId },
      });
      if (!dept || dept.deletedAt) {
        throw new BadRequestException('Selected department does not exist');
      }
    }

    // 3. Verify user if provided
    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: dto.userId },
      });
      if (!user || user.deletedAt) {
        throw new BadRequestException('Selected user does not exist');
      }

      const existing = await this.prisma.institutionStaff.findUnique({
        where: {
          instituteId_userId: {
            instituteId: dto.instituteId,
            userId: dto.userId,
          },
        },
      });
      if (existing) {
        if (existing.deletedAt) {
          // Restore previously soft-deleted staff
          return this.prisma.institutionStaff.update({
            where: { id: existing.id },
            data: {
              departmentId: dto.departmentId ?? existing.departmentId,
              designation: dto.designation,
              role: dto.role,
              shift: dto.shift ?? existing.shift,
              isPublished: dto.isPublished ?? true,
              displayOrder: dto.displayOrder ?? existing.displayOrder,
              deletedAt: null,
            },
            include: {
              institute: { select: { id: true, name: true, code: true } },
              department: { select: { id: true, name: true, code: true } },
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  avatarUrl: true,
                },
              },
            },
          });
        }
        throw new ConflictException(
          'This user is already registered as staff in this institution',
        );
      }
    }

    return this.prisma.institutionStaff.create({
      data: {
        instituteId: dto.instituteId,
        userId: dto.userId || null,
        name: dto.name?.trim() || null,
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        avatarUrl: dto.avatarUrl?.trim() || null,
        departmentId: dto.departmentId || null,
        designation: dto.designation.trim(),
        role: dto.role,
        shift: dto.shift || null,
        source: StaffSource.MANUAL,
        isPublished: dto.isPublished ?? true,
        displayOrder: dto.displayOrder ?? 0,
      },
      include: {
        institute: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  /**
   * Admin updates a staff record
   */
  async update(id: string, dto: UpdateInstitutionStaffDto) {
    const existing = await this.prisma.institutionStaff.findUnique({
      where: { id },
    });
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Staff record not found');
    }

    if (dto.departmentId) {
      const dept = await this.prisma.department.findUnique({
        where: { id: dto.departmentId },
      });
      if (!dept || dept.deletedAt) {
        throw new BadRequestException('Selected department does not exist');
      }
    }

    return this.prisma.institutionStaff.update({
      where: { id },
      data: {
        ...(dto.departmentId !== undefined && {
          departmentId: dto.departmentId,
        }),
        ...(dto.name !== undefined && { name: dto.name?.trim() || null }),
        ...(dto.email !== undefined && {
          email: dto.email?.trim().toLowerCase() || null,
        }),
        ...(dto.phone !== undefined && { phone: dto.phone?.trim() || null }),
        ...(dto.avatarUrl !== undefined && {
          avatarUrl: dto.avatarUrl?.trim() || null,
        }),
        ...(dto.designation !== undefined && {
          designation: dto.designation.trim(),
        }),
        ...(dto.role !== undefined && { role: dto.role }),
        ...(dto.shift !== undefined && { shift: dto.shift }),
        ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
        ...(dto.displayOrder !== undefined && {
          displayOrder: dto.displayOrder,
        }),
      },
      include: {
        institute: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  /**
   * Soft delete a staff record
   */
  async softDelete(id: string) {
    const existing = await this.prisma.institutionStaff.findUnique({
      where: { id },
    });
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Staff record not found');
    }

    await this.prisma.institutionStaff.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return {
      success: true,
      message: 'Staff record soft-deleted successfully',
      id,
    };
  }

  /**
   * Restore a soft-deleted staff record
   */
  async restore(id: string) {
    const existing = await this.prisma.institutionStaff.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Staff record not found');
    }

    return this.prisma.institutionStaff.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  /**
   * Auto-sync registered teachers into InstitutionStaff
   */
  async syncTeachers(instituteId?: string) {
    const whereTeacher: Prisma.TeacherProfileWhereInput = {
      ...(instituteId ? { instituteId } : {}),
      user: {
        deletedAt: null,
        status: 'ACTIVE',
      },
    };

    const teachers = await this.prisma.teacherProfile.findMany({
      where: whereTeacher,
      include: {
        user: true,
      },
    });

    let syncedCount = 0;

    for (const tp of teachers) {
      const staffRole = mapTeacherDesignationToRole(tp.designation);

      await this.prisma.institutionStaff.upsert({
        where: {
          instituteId_userId: {
            instituteId: tp.instituteId,
            userId: tp.userId,
          },
        },
        update: {
          departmentId: tp.departmentId,
          designation: tp.designation || 'Instructor',
          role: staffRole,
          shift: tp.shift,
          name: tp.user.name,
          email: tp.user.email,
          phone: tp.user.phone,
          avatarUrl: tp.user.avatarUrl,
          deletedAt: null,
        },
        create: {
          instituteId: tp.instituteId,
          userId: tp.userId,
          departmentId: tp.departmentId,
          name: tp.user.name,
          email: tp.user.email,
          phone: tp.user.phone,
          avatarUrl: tp.user.avatarUrl,
          designation: tp.designation || 'Instructor',
          role: staffRole,
          shift: tp.shift,
          source: StaffSource.AUTO_TEACHER,
          isPublished: true,
          displayOrder: staffRole === InstitutionStaffRole.PRINCIPAL ? 1 : 10,
        },
      });

      syncedCount++;
    }

    return {
      success: true,
      message: `Successfully synchronized ${syncedCount} teachers into Institution Staff`,
      syncedCount,
    };
  }
}
