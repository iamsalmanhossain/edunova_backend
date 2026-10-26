import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class TeacherDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(_teacherUserId: string) {
    return {
      message: 'Teacher dashboard overview endpoint ready for implementation',
    };
  }
}
