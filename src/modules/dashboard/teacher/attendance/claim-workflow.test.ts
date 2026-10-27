import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { TeacherAttendanceService } from './teacher-attendance.service.js';
import { StudentAttendanceService } from '../../student/attendance/student-attendance.service.js';
import { AuthService } from '../../../auth/services/auth.service.js';
import { PasswordHasherService } from '../../../auth/services/password-hasher.service.js';

dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter }) as any;
const teacherAttendanceService = new TeacherAttendanceService(prisma);
const studentAttendanceService = new StudentAttendanceService(prisma);

// Mock token, otp, redis, audit services for AuthService testing
const mockTokenService = {
  issue: async () => ({
    accessToken: 'mock_access_token_xyz',
    refreshToken: 'mock_refresh_token_abc',
  }),
} as any;
const mockOtpService = { sendOtp: async () => {}, verifyOtp: async () => ({ status: 'VALID' }) } as any;
const mockRedisService = { getClient: () => ({ del: async () => {} }) } as any;
const mockAuditService = { logEvent: async () => {} } as any;
const passwordHasher = new PasswordHasherService();

const authService = new AuthService(
  prisma,
  mockRedisService,
  mockOtpService,
  passwordHasher,
  mockTokenService,
  mockAuditService,
);

async function runClaimWorkflowTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING PRE-ENROLLMENT & ACCOUNT CLAIMING TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, title: string) {
    if (condition) {
      console.log(`✅ PASS: ${title}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${title}`);
      failed++;
    }
  }

  const testRoll1 = '999901';
  const testRoll2 = '999902';
  const testEmail1 = 'claimed.student9901@gmail.com';

  try {
    // 0. Locate Teacher 1 (CST, FIRST_SHIFT)
    const teacherUser = await prisma.user.findFirst({
      where: { email: 'teacher1@gmail.com', role: 'TEACHER' },
      include: { teacherProfile: true },
    });

    if (!teacherUser || !teacherUser.teacherProfile) {
      throw new Error('Teacher 1 not found.');
    }

    const { departmentId, shift } = teacherUser.teacherProfile;

    // Clean up past test students if any
    const pastTestStudents = await prisma.studentProfile.findMany({
      where: { rollNo: { in: [testRoll1, testRoll2] } },
      select: { userId: true },
    });
    if (pastTestStudents.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: pastTestStudents.map((s: any) => s.userId) } },
      });
    }

    // -------------------------------------------------------------
    // TEST 1: Teacher bulk pre-enrolls 2 students
    // -------------------------------------------------------------
    const preEnrollRes = await teacherAttendanceService.preEnrollStudents(teacherUser.id, {
      semester: 2,
      session: '2024-25',
      students: [
        {
          name: 'Pre-Enrolled Student One',
          rollNo: testRoll1,
          registrationNo: 'REG999901',
          gender: 'MALE',
        },
        {
          name: 'Pre-Enrolled Student Two',
          rollNo: testRoll2,
          registrationNo: 'REG999902',
          gender: 'FEMALE',
        },
      ],
    });

    assert(
      preEnrollRes.success === true &&
      preEnrollRes.data.totalEnrolled === 2 &&
      preEnrollRes.data.students.every((s: any) => s.isClaimed === false),
      'Test 1: Teacher successfully pre-enrolls students in bulk with isClaimed=false',
    );

    // -------------------------------------------------------------
    // TEST 2: Pre-enrolled students appear in attendance eligibility list
    // -------------------------------------------------------------
    const subject = await prisma.subject.findFirst({
      where: { departmentId: departmentId!, semester: 2, deletedAt: null },
    });

    if (!subject) throw new Error('Subject for semester 2 not found');

    const eligibleList = await teacherAttendanceService.getEligibleStudents(teacherUser.id, {
      semester: 2,
      subjectId: subject.id,
    });

    const student1 = eligibleList.data.students.find((s: any) => s.rollNo === testRoll1);
    const student2 = eligibleList.data.students.find((s: any) => s.rollNo === testRoll2);

    assert(
      student1 !== undefined &&
      student2 !== undefined &&
      student1.isClaimed === false,
      'Test 2: Pre-enrolled students immediately appear in Teacher Attendance student list',
    );

    // -------------------------------------------------------------
    // TEST 3: Teacher takes attendance for the pre-enrolled students
    // -------------------------------------------------------------
    const testDate = '2026-12-01';
    await prisma.attendanceSession.deleteMany({
      where: {
        departmentId: departmentId!,
        subjectId: subject.id,
        semester: 2,
        shift: shift!,
        date: new Date(testDate),
      },
    });

    const sessionRes = await teacherAttendanceService.createSession(teacherUser.id, {
      semester: 2,
      subjectId: subject.id,
      date: testDate,
      records: [
        { studentId: student1!.id, status: 'PRESENT' as any, remarks: 'Present in class' },
        { studentId: student2!.id, status: 'ABSENT' as any, remarks: 'Sick' },
      ],
      remarks: 'Lab class with pre-enrolled students',
    });

    assert(
      sessionRes.success === true &&
      sessionRes.data?.session?.status === 'FINALIZED',
      'Test 3: Teacher successfully takes and finalizes attendance for pre-enrolled students',
    );

    // -------------------------------------------------------------
    // TEST 4: Student 1 claims their account
    // -------------------------------------------------------------
    const claimRes = await authService.claimStudentAccount({
      departmentId: departmentId!,
      shift: shift!,
      rollNo: testRoll1,
      registrationNo: 'REG999901',
      email: testEmail1,
      password: 'StrongPassword123!',
      name: 'Claimed Student One',
    });

    assert(
      claimRes.success === true &&
      claimRes.data.student.isClaimed === true &&
      claimRes.data.student.user.email === testEmail1 &&
      claimRes.data.tokens.accessToken !== undefined,
      'Test 4: Student successfully claims their account, sets email/password, and receives tokens',
    );

    // -------------------------------------------------------------
    // TEST 5: Claimed student logs in and accesses previous attendance history
    // -------------------------------------------------------------
    const claimedUserId = claimRes.data.student.userId;
    const studentStats = await studentAttendanceService.getMyStats(claimedUserId);

    const subjectStat = studentStats.data.subjects?.find((s: any) => s.subjectId === subject.id);

    assert(
      subjectStat !== undefined &&
      subjectStat.presentClasses >= 1,
      'Test 5: Student can view their attendance history taken prior to claiming account',
    );

    // -------------------------------------------------------------
    // TEST 6: Duplicate claim attempt is rejected
    // -------------------------------------------------------------
    let duplicateClaimBlocked = false;
    try {
      await authService.claimStudentAccount({
        departmentId: departmentId!,
        shift: shift!,
        rollNo: testRoll1,
        email: 'another@email.com',
        password: 'Password123!',
      });
    } catch (err: any) {
      if (err.status === 409) {
        duplicateClaimBlocked = true;
      }
    }

    assert(
      duplicateClaimBlocked,
      'Test 6: Second claim attempt for already claimed student is rejected with 409 Conflict',
    );

    // -------------------------------------------------------------
    // CLEANUP
    // -------------------------------------------------------------
    await prisma.attendanceSession.deleteMany({
      where: {
        departmentId: departmentId!,
        subjectId: subject.id,
        semester: 2,
        shift: shift!,
        date: new Date(testDate),
      },
    });

    await prisma.user.deleteMany({
      where: { email: { in: [testEmail1] } },
    });
    if (student2?.userId) {
      await prisma.user.deleteMany({
        where: { id: student2.userId },
      });
    }

  } catch (err) {
    console.error('Fatal test error:', err);
  } finally {
    await prisma.$disconnect();
    console.log('\n====================================================');
    console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================');
    if (failed > 0) process.exit(1);
  }
}

runClaimWorkflowTests();
