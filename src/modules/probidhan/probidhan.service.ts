import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service.js';
import { AuditService } from '../../core/audit/audit.service.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';
import { CreateProbidhanDto } from './dto/create-probidhan.dto.js';
import { UpdateProbidhanDto } from './dto/update-probidhan.dto.js';
import { CalculateCgpaDto } from './dto/calculate-cgpa.dto.js';
import { LookupCgpaQueryDto } from './dto/lookup-cgpa.dto.js';
import { CgpaCalculatorService } from './cgpa-calculator.service.js';

@Injectable()
export class ProbidhanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly cgpaCalculator: CgpaCalculatorService,
  ) {}

  /**
   * Admin: Create a new Probidhan regulation
   */
  async create(
    dto: CreateProbidhanDto,
    admin: AuthenticatedUserContext,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const trimmedName = dto.name.trim();
    const existing = await this.prisma.probidhan.findUnique({
      where: { name: trimmedName },
    });

    if (existing && !existing.deletedAt) {
      throw new ConflictException(`Probidhan "${trimmedName}" already exists`);
    }

    const probidhan = existing
      ? await this.prisma.probidhan.update({
          where: { id: existing.id },
          data: {
            isActive: dto.isActive ?? true,
            semesterWeights: dto.semesterWeights as Prisma.InputJsonValue,
            deletedAt: null,
            version: { increment: 1 },
          },
        })
      : await this.prisma.probidhan.create({
          data: {
            name: trimmedName,
            isActive: dto.isActive ?? true,
            semesterWeights: dto.semesterWeights as Prisma.InputJsonValue,
          },
        });

    await this.auditService.logEvent({
      actorId: admin.id,
      action: 'PROBIDHAN_CREATED',
      entityType: 'Probidhan',
      entityId: probidhan.id,
      metadata: { name: probidhan.name, version: probidhan.version },
      ipAddress,
      userAgent,
    });

    return {
      message: 'Probidhan created successfully',
      probidhan,
    };
  }

  /**
   * Admin: Update a Probidhan and auto-increment version
   */
  async update(
    id: string,
    dto: UpdateProbidhanDto,
    admin: AuthenticatedUserContext,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const existing = await this.prisma.probidhan.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Probidhan not found');
    }

    if (dto.name && dto.name.trim() !== existing.name) {
      const duplicate = await this.prisma.probidhan.findUnique({
        where: { name: dto.name.trim() },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(`Probidhan "${dto.name.trim()}" already exists`);
      }
    }

    const updated = await this.prisma.probidhan.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.semesterWeights !== undefined && {
          semesterWeights: dto.semesterWeights as Prisma.InputJsonValue,
        }),
        version: { increment: 1 },
      },
    });

    await this.auditService.logEvent({
      actorId: admin.id,
      action: 'PROBIDHAN_UPDATED',
      entityType: 'Probidhan',
      entityId: updated.id,
      metadata: { name: updated.name, version: updated.version },
      ipAddress,
      userAgent,
    });

    return {
      message: 'Probidhan updated successfully',
      probidhan: updated,
    };
  }

  /**
   * Admin: Soft delete and deactivate a Probidhan
   */
  async remove(
    id: string,
    admin: AuthenticatedUserContext,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const existing = await this.prisma.probidhan.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('Probidhan not found');
    }

    const deactivated = await this.prisma.probidhan.update({
      where: { id },
      data: {
        isActive: false,
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });

    await this.auditService.logEvent({
      actorId: admin.id,
      action: 'PROBIDHAN_DEACTIVATED',
      entityType: 'Probidhan',
      entityId: deactivated.id,
      metadata: { name: deactivated.name, version: deactivated.version },
      ipAddress,
      userAgent,
    });

    return {
      message: 'Probidhan deactivated successfully',
      probidhan: deactivated,
    };
  }

  /**
   * Admin: List all Probidhans (including inactive/soft-deleted)
   */
  async findAllForAdmin() {
    const probidhans = await this.prisma.probidhan.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return {
      message: 'All Probidhans retrieved successfully',
      probidhans,
    };
  }

  /**
   * Public: Fetch all active Probidhans for offline caching & selection
   */
  async findAllActive() {
    const probidhans = await this.prisma.probidhan.findMany({
      where: {
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        isActive: true,
        version: true,
        semesterWeights: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { name: 'asc' },
    });

    return {
      message: 'Active Probidhans retrieved successfully',
      probidhans,
    };
  }

  /**
   * Public: Lightweight offline sync check
   */
  async syncByVersion(clientVersion = 0) {
    const updatedProbidhans = await this.prisma.probidhan.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        version: { gt: clientVersion },
      },
      select: {
        id: true,
        name: true,
        isActive: true,
        version: true,
        semesterWeights: true,
        updatedAt: true,
      },
      orderBy: { version: 'asc' },
    });

    if (updatedProbidhans.length === 0) {
      return {
        upToDate: true,
      };
    }

    const latestVersion = updatedProbidhans.reduce(
      (max, item) => (item.version > max ? item.version : max),
      clientVersion,
    );

    return {
      upToDate: false,
      latestVersion,
      probidhans: updatedProbidhans,
    };
  }

  /**
   * Public: Stateless standalone CGPA calculator
   */
  async calculateStatelessCgpa(dto: CalculateCgpaDto) {
    const probidhan = await this.prisma.probidhan.findFirst({
      where: {
        id: dto.probidhanId,
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        version: true,
        semesterWeights: true,
      },
    });

    if (!probidhan) {
      throw new NotFoundException('Active Probidhan not found');
    }

    const calculation = this.cgpaCalculator.calculate(
      dto.semesters,
      probidhan.semesterWeights,
      dto.simulated8thGpa,
    );

    return {
      message: 'CGPA calculated successfully',
      probidhan: {
        id: probidhan.id,
        name: probidhan.name,
        version: probidhan.version,
      },
      ...calculation,
    };
  }

  /**
   * Public: Lookup saved semester GPAs by student roll number for Quick CGPA Calculator autofill
   */
  async lookupByRollNo(query: LookupCgpaQueryDto) {
    const trimmedRoll = query.rollNo.trim();

    const student = await this.prisma.studentProfile.findFirst({
      where: {
        rollNo: trimmedRoll,
        deletedAt: null,
        user: { deletedAt: null },
      },
      select: {
        rollNo: true,
        user: {
          select: {
            name: true,
          },
        },
        department: {
          select: {
            code: true,
            name: true,
          },
        },
        probidhan: {
          select: {
            id: true,
            name: true,
            isActive: true,
            deletedAt: true,
          },
        },
        semesterResults: {
          select: {
            semester: true,
            gpa: true,
            isReferred: true,
          },
          orderBy: { semester: 'asc' },
        },
      },
    });

    if (!student) {
      throw new NotFoundException('No student found with this roll number.');
    }

    let resolvedProbidhan: { id: string; name: string } | null = null;

    if (query.probidhanId) {
      const requested = await this.prisma.probidhan.findFirst({
        where: {
          id: query.probidhanId,
          isActive: true,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });

      if (!requested) {
        throw new NotFoundException('Active Probidhan not found');
      }
      resolvedProbidhan = requested;
    } else if (
      student.probidhan &&
      student.probidhan.isActive &&
      !student.probidhan.deletedAt
    ) {
      resolvedProbidhan = {
        id: student.probidhan.id,
        name: student.probidhan.name,
      };
    } else {
      resolvedProbidhan = await this.prisma.probidhan.findFirst({
        where: { isActive: true, deletedAt: null },
        orderBy: { name: 'desc' },
        select: { id: true, name: true },
      });
    }

    return {
      message: 'Student semester results retrieved successfully',
      rollNo: student.rollNo,
      studentName: student.user.name,
      department: student.department?.code ?? student.department?.name ?? null,
      probidhan: resolvedProbidhan,
      semesters: student.semesterResults,
    };
  }
}
