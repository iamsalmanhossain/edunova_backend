import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class StudentAttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  private async getAuthorizedStudent(studentUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: studentUserId },
      include: {
        studentProfile: {
          include: {
            institute: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!user || user.role !== 'STUDENT' || user.deletedAt) {
      throw new NotFoundException('Student account not found or deactivated');
    }

    if (!user.studentProfile || user.studentProfile.deletedAt) {
      throw new NotFoundException('Student profile not found');
    }

    return user;
  }

  /**
   * Calculate Subject-Wise and Overall Attendance Percentages:
   * Formula: (Present Sessions / Eligible Finalized Sessions Held) * 100
   * Count only valid, finalized sessions that were actually held.
   */
  async getMyStats(studentUserId: string) {
    const student = await this.getAuthorizedStudent(studentUserId);
    const profile = student.studentProfile!;

    if (!profile.departmentId || !profile.semester || !profile.shift) {
      return {
        success: true,
        data: {
          message: 'Student profile is incomplete (missing department, semester, or shift)',
          subjects: [],
          overallPercentage: 0,
        },
      };
    }

    // 1. Fetch subjects for the student's current department and semester
    const subjects = await this.prisma.subject.findMany({
      where: {
        departmentId: profile.departmentId,
        semester: profile.semester,
        deletedAt: null,
      },
      orderBy: { code: 'asc' },
    });

    let totalEligibleSessions = 0;
    let totalPresentSessions = 0;

    const subjectStats = await Promise.all(
      subjects.map(async (subj) => {
        const [theorySessionsHeld, practicalSessionsHeld] = await Promise.all([
          this.prisma.attendanceSession.count({
            where: {
              departmentId: profile.departmentId!,
              shift: profile.shift as any,
              semester: profile.semester!,
              subjectId: subj.id,
              type: 'THEORY',
              status: 'FINALIZED',
              deletedAt: null,
            },
          }),
          this.prisma.attendanceSession.count({
            where: {
              departmentId: profile.departmentId!,
              shift: profile.shift as any,
              semester: profile.semester!,
              subjectId: subj.id,
              type: 'PRACTICAL',
              status: 'FINALIZED',
              deletedAt: null,
            },
          }),
        ]);

        const totalSessionsHeld = theorySessionsHeld + practicalSessionsHeld;

        // Student's records for this subject with session type
        const records = await this.prisma.attendanceRecord.findMany({
          where: {
            studentId: profile.id,
            session: {
              subjectId: subj.id,
              status: 'FINALIZED',
              deletedAt: null,
            },
          },
          select: { status: true, session: { select: { type: true } } },
        });

        const presentCount = records.filter((r) => r.status === 'PRESENT').length;
        const absentCount = records.filter((r) => r.status === 'ABSENT').length;

        const theoryPresent = records.filter(
          (r) => r.status === 'PRESENT' && r.session.type === 'THEORY',
        ).length;
        const practicalPresent = records.filter(
          (r) => r.status === 'PRESENT' && r.session.type === 'PRACTICAL',
        ).length;

        const theoryPercentage =
          theorySessionsHeld > 0
            ? Math.round((theoryPresent / theorySessionsHeld) * 1000) / 10
            : 0;

        const practicalPercentage =
          practicalSessionsHeld > 0
            ? Math.round((practicalPresent / practicalSessionsHeld) * 1000) / 10
            : 0;

        totalEligibleSessions += totalSessionsHeld;
        totalPresentSessions += presentCount;

        const percentage =
          totalSessionsHeld > 0
            ? Math.round((presentCount / totalSessionsHeld) * 1000) / 10
            : 0;

        return {
          subjectId: subj.id,
          subjectName: subj.name,
          subjectCode: subj.code,
          semester: subj.semester,
          credit: subj.credit,
          totalClassesHeld: totalSessionsHeld,
          presentClasses: presentCount,
          absentClasses: absentCount,
          attendancePercentage: percentage,
          breakdown: {
            theory: {
              classesHeld: theorySessionsHeld,
              present: theoryPresent,
              absent: theorySessionsHeld - theoryPresent,
              percentage: theoryPercentage,
            },
            practical: {
              classesHeld: practicalSessionsHeld,
              present: practicalPresent,
              absent: practicalSessionsHeld - practicalPresent,
              percentage: practicalPercentage,
            },
          },
        };
      }),
    );

    const overallPercentage =
      totalEligibleSessions > 0
        ? Math.round((totalPresentSessions / totalEligibleSessions) * 1000) / 10
        : 0;

    return {
      success: true,
      data: {
        student: {
          id: profile.id,
          name: student.name,
          rollNo: profile.rollNo,
          registrationNo: profile.registrationNo,
          semester: profile.semester,
          shift: profile.shift,
          department: profile.department,
          institute: profile.institute,
        },
        summary: {
          totalClassesHeld: totalEligibleSessions,
          totalPresent: totalPresentSessions,
          totalAbsent: totalEligibleSessions - totalPresentSessions,
          overallPercentage,
        },
        subjects: subjectStats,
      },
    };
  }

  /**
   * Student's Personal Attendance History Log:
   * View only their own attendance records.
   */
  async getMyHistory(
    studentUserId: string,
    query: {
      subjectId?: string;
      type?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const student = await this.getAuthorizedStudent(studentUserId);
    const profile = student.studentProfile!;

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AttendanceRecordWhereInput = {
      studentId: profile.id,
      session: {
        status: 'FINALIZED',
        deletedAt: null,
        ...(query.subjectId && { subjectId: query.subjectId }),
        ...(query.type && {
          type: (query.type === 'LAB' ? 'PRACTICAL' : query.type) as any,
        }),
        ...(query.startDate && { date: { gte: new Date(query.startDate) } }),
        ...(query.endDate && { date: { lte: new Date(query.endDate) } }),
      },
    };

    const [total, records] = await Promise.all([
      this.prisma.attendanceRecord.count({ where }),
      this.prisma.attendanceRecord.findMany({
        where,
        skip,
        take: limit,
        orderBy: { session: { date: 'desc' } },
        select: {
          id: true,
          status: true,
          remarks: true,
          createdAt: true,
          session: {
            select: {
              id: true,
              date: true,
              type: true,
              semester: true,
              shift: true,
              subject: { select: { id: true, name: true, code: true } },
              teacher: {
                select: {
                  designation: true,
                  user: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      success: true,
      data: records,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
