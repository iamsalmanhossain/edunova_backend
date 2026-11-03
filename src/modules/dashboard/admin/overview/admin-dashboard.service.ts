import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(instituteId?: string) {
    const instituteFilter = instituteId ? { instituteId } : {};

    // 1. Fetch Institute Info (if scoped to an institute)
    const institute = instituteId
      ? await this.prisma.institute.findUnique({
          where: { id: instituteId },
          select: { id: true, name: true, code: true, email: true, phone: true, address: true },
        })
      : null;

    // 2. Student Metrics
    const [
      totalStudents,
      activeStudents,
      pendingStudents,
      suspendedStudents,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          deletedAt: null,
          studentProfile: { deletedAt: null, ...instituteFilter },
        },
      }),
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          status: 'ACTIVE',
          deletedAt: null,
          studentProfile: { deletedAt: null, ...instituteFilter },
        },
      }),
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          status: 'PENDING',
          deletedAt: null,
          studentProfile: { deletedAt: null, ...instituteFilter },
        },
      }),
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          status: 'SUSPENDED',
          deletedAt: null,
          studentProfile: { deletedAt: null, ...instituteFilter },
        },
      }),
    ]);

    // 3. Teacher Metrics
    const [
      totalTeachers,
      approvedTeachers,
      pendingTeachers,
      rejectedTeachers,
    ] = await Promise.all([
      this.prisma.teacherProfile.count({
        where: { deletedAt: null, ...instituteFilter },
      }),
      this.prisma.teacherProfile.count({
        where: { approvalStatus: 'APPROVED', deletedAt: null, ...instituteFilter },
      }),
      this.prisma.teacherProfile.count({
        where: { approvalStatus: 'PENDING', deletedAt: null, ...instituteFilter },
      }),
      this.prisma.teacherProfile.count({
        where: { approvalStatus: 'REJECTED', deletedAt: null, ...instituteFilter },
      }),
    ]);

    // 4. Department & Subject Metrics
    const totalDepartments = instituteId
      ? await this.prisma.instituteDepartment.count({
          where: { instituteId },
        })
      : await this.prisma.department.count({
          where: { deletedAt: null },
        });

    const totalSubjects = await this.prisma.subject.count({
      where: { deletedAt: null },
    });

    // 5. Recent Pending Teachers for Action (Top 5)
    const pendingTeachersQueue = await this.prisma.teacherProfile.findMany({
      where: { approvalStatus: 'PENDING', deletedAt: null, ...instituteFilter },
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        designation: true,
        shift: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        department: { select: { id: true, name: true, code: true } },
      },
    });

    // 6. Recent Audit Logs (Top 5)
    const recentAuditLogs = await this.prisma.auditLog.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        createdAt: true,
        actor: { select: { id: true, name: true, role: true } },
      },
    });

    return {
      institute,
      metrics: {
        students: {
          total: totalStudents,
          active: activeStudents,
          pending: pendingStudents,
          suspended: suspendedStudents,
        },
        teachers: {
          total: totalTeachers,
          approved: approvedTeachers,
          pending: pendingTeachers,
          rejected: rejectedTeachers,
        },
        academics: {
          departmentsCount: totalDepartments,
          subjectsCount: totalSubjects,
        },
      },
      pendingApprovals: pendingTeachersQueue.map((t) => ({
        teacherId: t.id,
        userId: t.user.id,
        name: t.user.name,
        email: t.user.email,
        phone: t.user.phone,
        designation: t.designation,
        shift: t.shift,
        department: t.department?.name,
        submittedAt: t.createdAt,
      })),
      recentActivity: recentAuditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        performedBy: log.actor?.name || 'System',
        role: log.actor?.role,
        timestamp: log.createdAt,
      })),
    };
  }
}
