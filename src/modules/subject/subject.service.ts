import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { CreateSubjectDto } from './dto/create-subject.dto.js';
import { UpdateSubjectDto } from './dto/update-subject.dto.js';
import { QuerySubjectDto } from './dto/query-subject.dto.js';

@Injectable()
export class SubjectService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateSubjectDto) {
    const department = await this.prisma.department.findUnique({
      where: { id: dto.departmentId },
    });
    if (!department || department.deletedAt) {
      throw new NotFoundException('Department not found');
    }

    const existing = await this.prisma.subject.findUnique({
      where: {
        departmentId_code: {
          departmentId: dto.departmentId,
          code: dto.code.trim().toUpperCase(),
        },
      },
    });
    if (existing) {
      throw new ConflictException(`Subject with code ${dto.code} already exists in this department`);
    }

    return this.prisma.subject.create({
      data: {
        departmentId: dto.departmentId,
        name: dto.name.trim(),
        code: dto.code.trim().toUpperCase(),
        semester: dto.semester,
        credit: dto.credit ?? null,
      },
      select:{
        id:true,
        name:true,
        code:true,
        semester:true,
        credit:true,
      }
    });
  }

  async findAll(query: QuerySubjectDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {
      deletedAt: null,
      ...(query.departmentId && { departmentId: query.departmentId }),
      ...(query.semester && { semester: query.semester }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { code: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [total, items] = await Promise.all([
      this.prisma.subject.count({ where }),
      this.prisma.subject.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ semester: 'asc' }, { code: 'asc' }],
        include: {
          department: {
            select: { id: true, name: true, code: true },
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
    const subject = await this.prisma.subject.findUnique({
      where: { id },
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    if (!subject || subject.deletedAt) {
      throw new NotFoundException('Subject not found');
    }

    return subject;
  }

  async update(id: string, dto: UpdateSubjectDto) {
    const existing = await this.findOne(id);

    if (dto.code && dto.code.trim().toUpperCase() !== existing.code) {
      const code = dto.code.trim().toUpperCase();
      const duplicate = await this.prisma.subject.findUnique({
        where: {
          departmentId_code: {
            departmentId: existing.departmentId,
            code,
          },
        },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(`Subject with code ${code} already exists in this department`);
      }
    }

    return this.prisma.subject.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.code && { code: dto.code.trim().toUpperCase() }),
        ...(dto.semester && { semester: dto.semester }),
        ...(dto.credit !== undefined && { credit: dto.credit ?? null }),
      },
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.subject.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async restore(id: string) {
    const subject = await this.prisma.subject.findUnique({ where: { id } });
    if (!subject) throw new NotFoundException('Subject not found');
    if (!subject.deletedAt) throw new ConflictException('Subject is not deleted');

    return this.prisma.subject.update({
      where: { id },
      data: { deletedAt: null },
      include: {
        department: {
          select: { id: true, name: true, code: true },
        },
      },
    });
  }
}
