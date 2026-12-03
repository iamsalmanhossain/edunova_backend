import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ResultPublicationStatus } from '@prisma/client';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { CgpaCalculatorService } from '../../../probidhan/cgpa-calculator.service.js';
import { QueryStudentResultsDto } from './dto/query-student-results.dto.js';
import { UpsertStudentResultDto } from './dto/upsert-student-result.dto.js';
import { QueryStudentPerformanceDto } from './dto/query-student-performance.dto.js';
import { SelectStudentProbidhanDto } from './dto/select-student-probidhan.dto.js';
import { generateStudentResultPdf } from '../../teacher/marks/utils/pdf-generator.util.js';

@Injectable()
export class StudentResultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cgpaCalculator: CgpaCalculatorService,
  ) {}

  /**
   * Derive verified student profile from authenticated user session
   */
  private async getAuthorizedStudent(studentUserId: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { userId: studentUserId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        institute: { select: { id: true, name: true, address: true } },
        department: { select: { id: true, name: true, code: true } },
        probidhan: {
          select: {
            id: true,
            name: true,
            version: true,
            isActive: true,
            deletedAt: true,
            semesterWeights: true,
          },
        },
      },
    });

    if (!student || student.deletedAt) {
      throw new NotFoundException('Student profile not found');
    }

    return student;
  }

  /**
   * 1. View My Published Results
   * Strictly filters by student's own ID and only PUBLISHED status.
   */
  async getMyResults(studentUserId: string, query: QueryStudentResultsDto) {
    const student = await this.getAuthorizedStudent(studentUserId);

    const marks = await this.prisma.studentMark.findMany({
      where: {
        studentId: student.id,
        status: ResultPublicationStatus.PUBLISHED,
        deletedAt: null,
        exam: {
          deletedAt: null,
          status: ResultPublicationStatus.PUBLISHED,
          ...(query.semester != null && { semester: Number(query.semester) }),
          ...(query.session && { session: query.session.trim() }),
          ...(query.subjectId && { subjectId: query.subjectId }),
          ...(query.examType && { examType: query.examType }),
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
            teacher: {
              include: {
                user: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: { exam: { createdAt: 'desc' } },
    });

    if (marks.length === 0) {
      return {
        message: 'No published results available at this time',
        student: {
          name: student.user.name,
          rollNo: student.rollNo,
          department: student.department?.name,
          semester: student.semester,
          shift: student.shift,
          session: student.session,
        },
        stats: null,
        results: [],
      };
    }

    // Calculate overall GPA
    const totalPoints = marks.reduce((sum, m) => sum + (m.gradePoint ?? 0), 0);
    const gpa = Math.round((totalPoints / marks.length) * 100) / 100;
    const passedCount = marks.filter((m) => m.grade !== 'F').length;
    const failedCount = marks.length - passedCount;

    return {
      message: 'Published results retrieved successfully',
      student: {
        id: student.id,
        name: student.user.name,
        rollNo: student.rollNo,
        registrationNo: student.registrationNo,
        department: student.department?.name,
        semester: student.semester,
        shift: student.shift,
        session: student.session,
      },
      stats: {
        totalSubjects: marks.length,
        passedCount,
        failedCount,
        gpa,
      },
      results: marks.map((m) => ({
        markId: m.id,
        examId: m.exam.id,
        examName: m.exam.name,
        examType: m.exam.examType,
        subject: m.exam.subject,
        semester: m.exam.semester,
        shift: m.exam.shift,
        session: m.exam.session,
        totalMarks: m.totalMarks,
        obtainedMarks: m.obtainedMarks,
        percentage: m.percentage,
        grade: m.grade,
        gradePoint: m.gradePoint,
        remarks: m.remarks,
        publishedAt: m.exam.publishedAt,
        teacherName: m.exam.teacher.user.name,
      })),
    };
  }

  /**
   * 2. View Individual Result Details
   */
  async getMyResultDetails(studentUserId: string, examId: string) {
    const student = await this.getAuthorizedStudent(studentUserId);

    const mark = await this.prisma.studentMark.findFirst({
      where: {
        examId,
        studentId: student.id,
        status: ResultPublicationStatus.PUBLISHED,
        deletedAt: null,
        exam: {
          status: ResultPublicationStatus.PUBLISHED,
          deletedAt: null,
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true } },
            teacher: {
              include: { user: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!mark) {
      throw new NotFoundException(
        'Result record not found or has not been published yet',
      );
    }

    return {
      markId: mark.id,
      examId: mark.exam.id,
      examName: mark.exam.name,
      examType: mark.exam.examType,
      subject: mark.exam.subject,
      department: mark.exam.department,
      semester: mark.exam.semester,
      shift: mark.exam.shift,
      session: mark.exam.session,
      totalMarks: mark.totalMarks,
      obtainedMarks: mark.obtainedMarks,
      percentage: mark.percentage,
      grade: mark.grade,
      gradePoint: mark.gradePoint,
      remarks: mark.remarks,
      publishedAt: mark.exam.publishedAt,
      teacherName: mark.exam.teacher.user.name,
    };
  }

  /**
   * 3. Download Student's Own Published Result PDF
   */
  async downloadMyResultPdf(
    studentUserId: string,
    examId: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const student = await this.getAuthorizedStudent(studentUserId);

    const mark = await this.prisma.studentMark.findFirst({
      where: {
        examId,
        studentId: student.id,
        status: ResultPublicationStatus.PUBLISHED,
        deletedAt: null,
        exam: {
          status: ResultPublicationStatus.PUBLISHED,
          deletedAt: null,
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { id: true, name: true, code: true } },
            department: { select: { id: true, name: true } },
            institute: { select: { id: true, name: true, address: true } },
            teacher: {
              include: { user: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!mark) {
      throw new NotFoundException(
        'Result record not found or has not been published yet',
      );
    }

    const buffer = await generateStudentResultPdf({
      instituteName: mark.exam.institute.name,
      instituteAddress: mark.exam.institute.address || undefined,
      studentName: student.user.name,
      rollNo: student.rollNo || '-',
      registrationNo: student.registrationNo || undefined,
      departmentName: mark.exam.department.name,
      semester: mark.exam.semester,
      shift: mark.exam.shift,
      session: mark.exam.session,
      examName: mark.exam.name,
      examType: mark.exam.examType,
      subjectName: mark.exam.subject.name,
      subjectCode: mark.exam.subject.code,
      totalMarks: mark.totalMarks,
      obtainedMarks: mark.obtainedMarks,
      percentage: mark.percentage,
      grade: mark.grade || '-',
      gradePoint: mark.gradePoint ?? 0,
      remarks: mark.remarks || undefined,
      status: mark.status,
      publishedAt: mark.exam.publishedAt,
      teacherName: mark.exam.teacher?.user?.name || 'Faculty Instructor',
    });

    const cleanSubjectName = (mark.exam.subject?.name || mark.exam.subject?.code || 'Subject')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const cleanExamName = (mark.exam.name || 'Exam')
      .trim()
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .replace(/\s+/g, '_');
    const fileName = `${cleanSubjectName}_${cleanExamName}_Transcript.pdf`;

    return { buffer, fileName };
  }

  /**
   * 4. Upsert Semester GPA & Return Recalculated CGPA + Performance Analytics
   */
  async upsertSemesterResult(studentUserId: string, dto: UpsertStudentResultDto) {
    const student = await this.getAuthorizedStudent(studentUserId);

    const targetDepartmentId = dto.departmentId ?? student.departmentId;
    if (!targetDepartmentId) {
      throw new BadRequestException(
        'No department assigned to your student profile. Please provide a departmentId.',
      );
    }

    const targetSemester = dto.semester ?? student.semester;
    if (!targetSemester || !Number.isInteger(targetSemester) || targetSemester < 1 || targetSemester > 8) {
      throw new BadRequestException('Please provide a valid semester between 1 and 8');
    }

    const targetProbidhanId = dto.probidhanId ?? student.probidhanId;
    if (!targetProbidhanId) {
      throw new BadRequestException(
        'Please provide a probidhanId or select your Probidhan first',
      );
    }

    const [department, probidhan] = await Promise.all([
      this.prisma.department.findFirst({
        where: { id: targetDepartmentId, deletedAt: null },
        select: { id: true, name: true, code: true },
      }),
      this.prisma.probidhan.findFirst({
        where: { id: targetProbidhanId, isActive: true, deletedAt: null },
        select: { id: true, name: true, version: true, semesterWeights: true },
      }),
    ]);

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    if (!probidhan) {
      throw new NotFoundException('Active Probidhan not found');
    }

    // Persist selected Probidhan on StudentProfile if not already set
    if (!student.probidhanId) {
      await this.prisma.studentProfile.update({
        where: { id: student.id },
        data: { probidhanId: probidhan.id },
      });
    }

    const isReferred = dto.gpa === 0 ? true : Boolean(dto.isReferred);

    const savedResult = await this.prisma.studentResult.upsert({
      where: {
        studentId_semester: {
          studentId: student.id,
          semester: targetSemester,
        },
      },
      create: {
        studentId: student.id,
        departmentId: department.id,
        probidhanId: probidhan.id,
        semester: targetSemester,
        gpa: dto.gpa,
        isReferred,
      },
      update: {
        departmentId: department.id,
        probidhanId: probidhan.id,
        gpa: dto.gpa,
        isReferred,
      },
      include: {
        department: { select: { id: true, name: true, code: true } },
        probidhan: { select: { id: true, name: true, version: true } },
      },
    });

    const allResults = await this.prisma.studentResult.findMany({
      where: { studentId: student.id },
      orderBy: { semester: 'asc' },
    });

    const calculation = this.cgpaCalculator.calculate(
      allResults.map((r) => ({
        semester: r.semester,
        gpa: r.gpa,
        isReferred: r.isReferred,
      })),
      probidhan.semesterWeights,
      dto.simulated8thGpa,
    );

    return {
      message: `Semester ${dto.semester ?? targetSemester} GPA saved successfully`,
      result: savedResult,
      probidhan: {
        id: probidhan.id,
        name: probidhan.name,
        version: probidhan.version,
      },
      ...calculation,
    };
  }

  /**
   * 4b. Select / Switch Student's Active Probidhan & Recalculate CGPA
   */
  async selectProbidhan(studentUserId: string, dto: SelectStudentProbidhanDto) {
    const student = await this.getAuthorizedStudent(studentUserId);

    const probidhan = await this.prisma.probidhan.findFirst({
      where: { id: dto.probidhanId, isActive: true, deletedAt: null },
      select: { id: true, name: true, version: true, semesterWeights: true },
    });

    if (!probidhan) {
      throw new NotFoundException('Active Probidhan not found');
    }

    await this.prisma.studentProfile.update({
      where: { id: student.id },
      data: { probidhanId: probidhan.id },
    });

    const results = await this.prisma.studentResult.findMany({
      where: { studentId: student.id },
      orderBy: { semester: 'asc' },
    });

    const calculation = this.cgpaCalculator.calculate(
      results.map((r) => ({
        semester: r.semester,
        gpa: r.gpa,
        isReferred: r.isReferred,
      })),
      probidhan.semesterWeights,
      dto.simulated8thGpa,
    );

    return {
      message: `Probidhan "${probidhan.name}" selected successfully`,
      probidhan: {
        id: probidhan.id,
        name: probidhan.name,
        version: probidhan.version,
      },
      ...calculation,
    };
  }

  /**
   * 5. Fetch All Saved Semester GPAs + Actual/Projected CGPA & Performance Analytics
   */
  async getPerformance(studentUserId: string, query: QueryStudentPerformanceDto) {
    const student = await this.getAuthorizedStudent(studentUserId);

    const results = await this.prisma.studentResult.findMany({
      where: { studentId: student.id },
      include: {
        department: { select: { id: true, name: true, code: true } },
        probidhan: {
          select: {
            id: true,
            name: true,
            version: true,
            semesterWeights: true,
          },
        },
      },
      orderBy: { semester: 'asc' },
    });

    let activeProbidhan: {
      id: string;
      name: string;
      version: number;
      semesterWeights: unknown;
    } | null = null;

    if (query.probidhanId) {
      activeProbidhan = await this.prisma.probidhan.findFirst({
        where: { id: query.probidhanId, isActive: true, deletedAt: null },
        select: { id: true, name: true, version: true, semesterWeights: true },
      });
      if (!activeProbidhan) {
        throw new NotFoundException('Active Probidhan not found');
      }
    } else if (student.probidhan && student.probidhan.isActive && !student.probidhan.deletedAt) {
      activeProbidhan = {
        id: student.probidhan.id,
        name: student.probidhan.name,
        version: student.probidhan.version,
        semesterWeights: student.probidhan.semesterWeights,
      };
    } else if (results.length > 0) {
      activeProbidhan = results[results.length - 1].probidhan;
    } else {
      activeProbidhan = await this.prisma.probidhan.findFirst({
        where: { isActive: true, deletedAt: null },
        orderBy: { name: 'desc' },
        select: { id: true, name: true, version: true, semesterWeights: true },
      });
    }

    const calculation = activeProbidhan
      ? this.cgpaCalculator.calculate(
          results.map((r) => ({
            semester: r.semester,
            gpa: r.gpa,
            isReferred: r.isReferred,
          })),
          activeProbidhan.semesterWeights,
          query.simulated8thGpa,
        )
      : null;

    return {
      message: 'Student performance retrieved successfully',
      student: {
        id: student.id,
        name: student.user.name,
        rollNo: student.rollNo,
        registrationNo: student.registrationNo,
        department: student.department?.name ?? null,
        semester: student.semester,
      },
      probidhan: activeProbidhan
        ? {
            id: activeProbidhan.id,
            name: activeProbidhan.name,
            version: activeProbidhan.version,
          }
        : null,
      results,
      ...(calculation ?? {
        actualCgpa: 0,
        projectedCgpa: 0,
        projected8thGpaUsed: query.simulated8thGpa ?? 4.0,
        is8thSemesterSimulated: true,
        totalSubmittedWeight: 0,
        totalProjectedWeight: 0,
        breakdown: [],
        analytics: {
          totalCompletedSemesters: 0,
          trend: 'stable',
          gpaChangeFromPrevious: null,
          highestSemester: null,
          lowestSemester: null,
          referredSummary: {
            hasReferred: false,
            totalReferred: 0,
            referredSemesters: [],
          },
        },
      }),
    };
  }

  /**
   * 6. Delete/Reset a Specific Semester's GPA Entry
   */
  async deleteSemesterResult(studentUserId: string, semester: number) {
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new BadRequestException('Semester must be an integer between 1 and 8');
    }

    const student = await this.getAuthorizedStudent(studentUserId);

    const existing = await this.prisma.studentResult.findUnique({
      where: {
        studentId_semester: {
          studentId: student.id,
          semester,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`No result found for semester ${semester}`);
    }

    await this.prisma.studentResult.delete({
      where: {
        studentId_semester: {
          studentId: student.id,
          semester,
        },
      },
    });

    return {
      message: `Semester ${semester} GPA removed successfully`,
      semester,
    };
  }
}
