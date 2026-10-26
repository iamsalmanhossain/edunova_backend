import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class StudentDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(_studentUserId: string) {
    return {
      message: 'Student dashboard overview endpoint ready for implementation',
    };
  }
}
