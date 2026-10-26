import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(_instituteId?: string) {
    return {
      message: 'Admin dashboard overview endpoint ready for implementation',
    };
  }
}
