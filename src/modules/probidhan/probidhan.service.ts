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

    return { rollNo: student.rollNo, probidhan: resolvedProbidhan, semesters: student.semesterResults };
  }
}
