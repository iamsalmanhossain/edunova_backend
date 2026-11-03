import { Injectable, NotFoundException } from '@nestjs/common';
import { ResultPublicationStatus } from '@prisma/client';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';

@Injectable()
export class StudentDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(studentUserId: string) {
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
      throw new NotFoundException('Student account not found or has been deactivated');
    }

    const profile = user.studentProfile;
    if (!profile || profile.deletedAt) {
      throw new NotFoundException('Student profile not found');
    }

    // 1. Subjects in current semester
    const enrolledSubjects = profile.departmentId && profile.semester
      ? await this.prisma.subject.findMany({
          where: {
            departmentId: profile.departmentId,
            semester: profile.semester,
            deletedAt: null,
          },
          select: { id: true, name: true, code: true, credit: true },
          orderBy: { code: 'asc' },
        })
      : [];

    // 2. Attendance Summary
    let totalEligibleSessions = 0;
    let totalPresentSessions = 0;

    if (profile.departmentId && profile.semester && profile.shift) {
      totalEligibleSessions = await this.prisma.attendanceSession.count({
        where: {
          departmentId: profile.departmentId,
          shift: profile.shift as any,
          semester: profile.semester,
          status: 'FINALIZED',
          deletedAt: null,
        },
      });

      totalPresentSessions = await this.prisma.attendanceRecord.count({
        where: {
          studentId: profile.id,
          status: 'PRESENT',
          session: {
            status: 'FINALIZED',
            deletedAt: null,
          },
        },
      });
    }

    const attendancePercentage =
      totalEligibleSessions > 0
        ? Math.round((totalPresentSessions / totalEligibleSessions) * 1000) / 10
        : 0;

    // 3. Results / Marks Summary
    const marks = await this.prisma.studentMark.findMany({
      where: {
        studentId: profile.id,
        status: ResultPublicationStatus.PUBLISHED,
        deletedAt: null,
        exam: {
          deletedAt: null,
          status: ResultPublicationStatus.PUBLISHED,
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: { exam: { createdAt: 'desc' } },
    });

    const totalPoints = marks.reduce((sum, m) => sum + (m.gradePoint ?? 0), 0);
    const gpa = marks.length > 0 ? Math.round((totalPoints / marks.length) * 100) / 100 : 0;
    const passedCount = marks.filter((m) => m.grade !== 'F').length;
    const failedCount = marks.length - passedCount;

    // 4. Recent Attendance Records (Last 5)
    const recentAttendance = await this.prisma.attendanceRecord.findMany({
      where: {
        studentId: profile.id,
        session: {
          status: 'FINALIZED',
          deletedAt: null,
        },
      },
      take: 5,
      orderBy: { session: { date: 'desc' } },
      select: {
        id: true,
        status: true,
        createdAt: true,
        session: {
          select: {
            date: true,
            type: true,
            subject: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    return {
      student: {
        id: profile.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        rollNo: profile.rollNo,
        registrationNo: profile.registrationNo,
        semester: profile.semester,
        shift: profile.shift,
        session: profile.session,
        department: profile.department,
        institute: profile.institute,
      },
      metrics: {
        attendance: {
          totalClassesHeld: totalEligibleSessions,
          totalPresent: totalPresentSessions,
          totalAbsent: totalEligibleSessions - totalPresentSessions,
          attendancePercentage,
        },
        academics: {
          totalEnrolledSubjects: enrolledSubjects.length,
          publishedResultsCount: marks.length,
          passedCount,
          failedCount,
          gpa,
        },
      },
      enrolledSubjects,
      recentResults: marks.slice(0, 5).map((m) => ({
        markId: m.id,
        examId: m.exam.id,
        examName: m.exam.name,
        examType: m.exam.examType,
        subject: m.exam.subject,
        grade: m.grade,
        gradePoint: m.gradePoint,
        obtainedMarks: m.obtainedMarks,
        totalMarks: m.totalMarks,
        publishedAt: m.exam.publishedAt,
      })),
      recentAttendance: recentAttendance.map((rec) => ({
        id: rec.id,
        status: rec.status,
        date: rec.session.date,
        sessionType: rec.session.type,
        subject: rec.session.subject,
      })),
    };
  }
}
