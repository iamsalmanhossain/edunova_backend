import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { CreateDepartmentDto } from './dto/create-department.dto.js';
import { UpdateDepartmentDto } from './dto/update-department.dto.js';
import { QueryDepartmentDto } from './dto/query-department.dto.js';

@Injectable()
export class DepartmentService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Super Admin creates a Master Department globally (e.g. CST, Civil, Electrical)
   */
  async create(dto: CreateDepartmentDto) {
    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.department.findUnique({
      where: { code },
    });
    if (existing) {
      throw new ConflictException(`Department with code ${code} already exists in master catalog`);
    }

    return this.prisma.department.create({
      data: {
        name: dto.name.trim(),
        code,
        description: dto.description?.trim() || null,
      }
    });
  }

  /**
   * List departments. If instituteId is passed, returns only departments offered by that institute!
   */
  async findAll(query: QueryDepartmentDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    // If querying for a specific institute (e.g. student/teacher registration dropdown)
    if (query.instituteId) {
      const institute = await this.prisma.institute.findUnique({
        where: { id: query.instituteId },
      });
      if (!institute || !institute.isActive || institute.deletedAt) {
        throw new NotFoundException('Institute not found or inactive');
      }

      const where: any = {
        instituteId: query.instituteId,
        isActive: true,
        deletedAt: null,
        department: {
          deletedAt: null,
          ...(query.search && {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }),
        },
      };

      const [total, assigned] = await Promise.all([
        this.prisma.instituteDepartment.count({ where }),
        this.prisma.instituteDepartment.findMany({
          where,
          skip,
          take: limit,
          include: {
            department: {
              include: {
                _count: { select: { subjects: true } },
              },
            },
          },
          orderBy: { department: { name: 'asc' } },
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
        data: assigned.map((item) => ({
          ...item.department,
          instituteDepartmentId: item.id,
        })),
      };
    }

    // Otherwise return global master catalog
    const where: any = {
      deletedAt: null,
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { code: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [total, items] = await Promise.all([
      this.prisma.department.count({ where }),
      this.prisma.department.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              subjects: true,
              instituteDepartments: true,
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
      data: items,
    };
  }

  async findOne(id: string) {
    const dept = await this.prisma.department.findUnique({
      where: { id },
      include: {
        subjects: {
          where: { deletedAt: null },
          orderBy: [{ semester: 'asc' }, { code: 'asc' }],
        },
        _count: {
          select: {
            instituteDepartments: true,
            studentProfiles: true,
            teacherProfiles: true,
          },
        },
      },
    });

    if (!dept || dept.deletedAt) {
      throw new NotFoundException('Department not found');
    }

    return dept;
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    const existing = await this.findOne(id);

    if (dto.code && dto.code.trim().toUpperCase() !== existing.code) {
      const code = dto.code.trim().toUpperCase();
      const duplicate = await this.prisma.department.findUnique({
        where: { code },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(`Department with code ${code} already exists`);
      }
    }

    return this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.code && { code: dto.code.trim().toUpperCase() }),
        ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
      },
    });
  }

  async remove(id: string) {
    const dept = await this.prisma.department.findUnique({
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

    if (!dept || dept.deletedAt) {
      throw new NotFoundException('Department not found');
    }

    if (dept._count.studentProfiles > 0 || dept._count.teacherProfiles > 0) {
      throw new ConflictException(
        `Cannot delete department: ${dept._count.studentProfiles} student(s) and ${dept._count.teacherProfiles} teacher(s) are registered under this department.`,
      );
    }

    return this.prisma.department.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async restore(id: string) {
    const dept = await this.prisma.department.findUnique({ where: { id } });
    if (!dept) throw new NotFoundException('Department not found');
    if (!dept.deletedAt) throw new ConflictException('Department is not deleted');

    return this.prisma.department.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  /**
   * Assign a master department to an institute
   */
  async assignToInstitute(instituteId: string, departmentId: string) {
    const [institute, department] = await Promise.all([
      this.prisma.institute.findUnique({ where: { id: instituteId } }),
      this.prisma.department.findUnique({ where: { id: departmentId } }),
    ]);

    if (!institute || !institute.isActive || institute.deletedAt) {
      throw new NotFoundException('Institute not found or inactive');
    }
    if (!department || department.deletedAt) {
      throw new NotFoundException('Department not found in master catalog');
    }

    return this.prisma.instituteDepartment.upsert({
      where: {
        instituteId_departmentId: {
          instituteId,
          departmentId,
        },
      },
      create: {
        instituteId,
        departmentId,
        isActive: true,
        deletedAt: null,
      },
      update: {
        isActive: true,
        deletedAt: null,
      },
      include: {
        department: true,
        institute: { select: { id: true, name: true, code: true } },
      },
    });
  }

  /**
   * Remove/deactivate department from an institute (soft delete)
   */
  async removeFromInstitute(instituteId: string, departmentId: string) {
    const existing = await this.prisma.instituteDepartment.findUnique({
      where: {
        instituteId_departmentId: {
          instituteId,
          departmentId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('This department is not assigned to the institute');
    }

    return this.prisma.instituteDepartment.update({
      where: {
        instituteId_departmentId: {
          instituteId,
          departmentId,
        },
      },
      data: {
        isActive: false,
        deletedAt: new Date(),
      },
    });
  }
}
