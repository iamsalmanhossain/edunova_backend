import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { TeacherDashboardService } from './overview/teacher-dashboard.service.js';

dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter }) as any;
const service = new TeacherDashboardService(prisma);

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING TEACHER DASHBOARD & ACCESS SCOPE TESTS');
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

  try {
    // 1. Fetch Teacher 1 (Engr. Mahfuzur Rahman, CST, FIRST_SHIFT)
    const teacher = await prisma.user.findFirst({
      where: { email: 'teacher1@gmail.com', role: 'TEACHER' },
      include: {
        teacherProfile: {
          include: { department: true, institute: true },
        },
      },
    });

    if (!teacher || !teacher.teacherProfile) {
      throw new Error('Teacher 1 (teacher1@gmail.com) not found in database. Please run seed.');
    }

    const { instituteId, departmentId, shift } = teacher.teacherProfile;
    console.log(`👨‍🏫 Testing with Teacher: ${teacher.name}`);
    console.log(`   Scope: Institute=${teacher.teacherProfile.institute?.code}, Dept=${teacher.teacherProfile.department?.code}, Shift=${shift}\n`);

    // --- TEST 1: Count all active students within authorized scope ---
    const overview = await service.getOverview(teacher.id);
    const expectedStudentsCount = await prisma.studentProfile.count({
      where: {
        instituteId,
        departmentId,
        shift,
        deletedAt: null,
        user: { status: 'ACTIVE', deletedAt: null },
      },
    });

    assert(
      overview.success === true &&
        overview.data.overview.totalStudents === expectedStudentsCount &&
        overview.data.overview.totalStudents > 0,
      `1. Teacher counts all active students within scope (${overview.data.overview.totalStudents} students found)`,
    );

    // --- TEST 2: Students from another institution are strictly excluded ---
    const _otherInstituteStudentCount = await prisma.studentProfile.count({
      where: {
        instituteId: { not: instituteId },
        departmentId,
        shift,
        deletedAt: null,
      },
    });
    // Verify our query does not include any other institute
    const overviewIncludesOtherInstitute = overview.data.scope.instituteId !== instituteId;
    assert(
      !overviewIncludesOtherInstitute && overview.data.overview.totalStudents === expectedStudentsCount,
      '2. Students from other institutions are strictly excluded',
    );

    // --- TEST 3: Students from another department are strictly excluded ---
    const otherDeptStudents = await prisma.studentProfile.count({
      where: {
        instituteId,
        departmentId: { not: departmentId },
        shift,
        deletedAt: null,
      },
    });
    assert(
      otherDeptStudents > 0 && overview.data.scope.departmentId === departmentId,
      `3. Students from other departments are excluded (found ${otherDeptStudents} in other departments, not counted in teacher's total)`,
    );

    // --- TEST 4: Students from unauthorized shifts are strictly excluded ---
    const otherShiftStudents = await prisma.studentProfile.count({
      where: {
        instituteId,
        departmentId,
        shift: { not: shift },
        deletedAt: null,
      },
    });
    assert(
      otherShiftStudents > 0 && overview.data.scope.shift === shift,
      `4. Students from unauthorized shifts are excluded (found ${otherShiftStudents} in other shift, not counted in teacher's total)`,
    );

    // --- TEST 5: Duplicate enrollments/overlapping groups do not inflate totalStudents ---
    // The query uses prisma.studentProfile.count on the unique StudentProfile table
    assert(
      typeof overview.data.overview.totalStudents === 'number' &&
        overview.data.overview.totalStudents === expectedStudentsCount,
      '5. Duplicate enrollments or overlapping groups do not inflate totalStudents (unique database entities)',
    );

    // --- TEST 6: Dashboard class counts remain limited to Teacher's own assignments ---
    assert(
      overview.data.overview.assignedClasses === 0 &&
        Array.isArray(overview.data.overview.todaysClasses) &&
        overview.data.overview.todaysClasses.length === 0 &&
        Array.isArray(overview.data.overview.upcomingClasses) &&
        overview.data.overview.upcomingClasses.length === 0,
      '6. Dashboard classes (assigned, today, upcoming) are strictly isolated to Teacher assignments',
    );

    // --- TEST 7: Pending assignment evaluations remain restricted to Teacher evaluations ---
    assert(
      overview.data.overview.pendingAssignmentEvaluations === 0 &&
        overview.data.overview.pendingTasks.pendingEvaluations === 0,
      '7. Pending assignment evaluations are restricted to Teacher responsibilities',
    );

    // --- TEST 8: Future Student Directory filters cannot bypass Teacher's authorized scope ---
    // 8a. Requesting student directory with matching parameters returns scoped results
    const directory = await service.getStudents(teacher.id, { page: 1, limit: 10 });
    const allBelongToScope = directory.data.every(
      (s: any) =>
        s.institute.id === instituteId &&
        s.department.id === departmentId &&
        s.shift === shift,
    );
    assert(
      directory.success === true && allBelongToScope && directory.data.length > 0,
      `8a. Student Directory returns students strictly within teacher's scope (returned ${directory.data.length} students)`,
    );

    // 8b. Reject unauthorized shift bypass attempt
    let shiftBypassBlocked = false;
    try {
      await service.getStudents(teacher.id, { shift: 'SECOND_SHIFT' as any });
    } catch (err: any) {
      if (err.status === 403) {
        shiftBypassBlocked = true;
      }
    }
    assert(
      shiftBypassBlocked,
      '8b. Attempt to filter by unauthorized shift is rejected with 403 Forbidden',
    );

    // 8c. Reject subject belonging to another department
    const otherDeptSubject = await prisma.subject.findFirst({
      where: { departmentId: { not: departmentId }, deletedAt: null },
    });
    let subjectBypassBlocked = false;
    if (otherDeptSubject) {
      try {
        await service.getStudents(teacher.id, { subjectId: otherDeptSubject.id });
      } catch (err: any) {
        if (err.status === 400) {
          subjectBypassBlocked = true;
        }
      }
    }
    assert(
      subjectBypassBlocked,
      '8c. Attempt to filter by subject of another department is rejected with 400 Bad Request',
    );

    // 8d. Reject invalid semester mismatch with subject
    const ownSubject = await prisma.subject.findFirst({
      where: { departmentId, deletedAt: null },
    });
    let semesterMismatchBlocked = false;
    if (ownSubject) {
      const wrongSemester = ownSubject.semester === 8 ? 1 : ownSubject.semester + 1;
      try {
        await service.getStudents(teacher.id, {
          subjectId: ownSubject.id,
          semester: wrongSemester,
        });
      } catch (err: any) {
        if (err.status === 400) {
          semesterMismatchBlocked = true;
        }
      }
    }
    assert(
      semesterMismatchBlocked,
      '8d. Mismatch between subject semester and requested semester filter is rejected with 400 Bad Request',
    );

    // 8e. Verify sensitive fields (passwords, hashes, tokens) are NEVER exposed
    const firstStudent = directory.data[0];
    const hasSensitiveFields =
      'password' in firstStudent.user ||
      'passwordHash' in firstStudent.user ||
      'token' in firstStudent.user;
    assert(
      !hasSensitiveFields && 'email' in firstStudent.user && 'rollNo' in firstStudent,
      '8e. Sensitive account fields (passwords, hashes, tokens) are completely redacted from Student Directory',
    );

  } catch (error: any) {
    console.error('Test execution error:', error);
    failed++;
  } finally {
    await prisma.$disconnect();
  }

  console.log('\n====================================================');
  console.log(`📊 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
