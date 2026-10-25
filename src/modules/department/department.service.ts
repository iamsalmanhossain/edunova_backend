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
  async findOne(id: string) {
    return this.prisma.department.findUnique({ where: { id } });
  }
}
