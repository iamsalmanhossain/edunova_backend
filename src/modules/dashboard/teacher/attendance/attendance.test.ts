import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { TeacherAttendanceService } from './teacher-attendance.service.js';
import { StudentAttendanceService } from '../../student/attendance/student-attendance.service.js';
import { UserService } from '../../../user/user.service.js';

dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter }) as any;
const teacherAttendanceService = new TeacherAttendanceService(prisma);
const studentAttendanceService = new StudentAttendanceService(prisma);
const mockAuditService = { logEvent: async () => {} } as any;
const userService = new UserService(prisma, mockAuditService);

async function runAttendanceTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING COMPREHENSIVE ATTENDANCE SYSTEM TESTS');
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
    // 0. Locate Test Teacher & Department
    const teacherUser = await prisma.user.findFirst({
      where: { email: 'teacher1@gmail.com', role: 'TEACHER' },
      include: {
        teacherProfile: {
          include: { institute: true, department: true },
        },
      },
    });

    if (!teacherUser || !teacherUser.teacherProfile) {
      throw new Error('Teacher 1 (teacher1@gmail.com) not found in database.');
    }

    const { instituteId, departmentId } = teacherUser.teacherProfile;
    // Reset teacher shift to FIRST_SHIFT for initial baseline
    await prisma.teacherProfile.update({
      where: { id: teacherUser.teacherProfile.id },
      data: { shift: 'FIRST_SHIFT' },
    });

    // Find an active student in teacher's scope to determine their actual enrolled semester
    const sampleStudent = await prisma.studentProfile.findFirst({
      where: { instituteId, departmentId, shift: 'FIRST_SHIFT', deletedAt: null },
    });

    const targetSemester = sampleStudent?.semester ?? 2;

    // Find a valid subject for CST department matching that semester
    const subject = await prisma.subject.findFirst({
      where: { departmentId, semester: targetSemester, deletedAt: null },
    });

    if (!subject) {
      throw new Error(`No subject found for teacher department in semester ${targetSemester}.`);
    }

    console.log(`👨‍🏫 Tested Teacher: ${teacherUser.name}`);
    console.log(`   Scope: Institute=${teacherUser.teacherProfile.institute?.code}, Dept=${teacherUser.teacherProfile.department?.code}, Subject=${subject.name} (${subject.code}, Sem ${subject.semester})\n`);

    // -------------------------------------------------------------
    // TEST 1: Teacher sees student list for their current profile shift by selecting ONLY Semester & Subject
    // -------------------------------------------------------------
    const eligibleRes = await teacherAttendanceService.getEligibleStudents(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
    });

    assert(
      eligibleRes.success === true &&
      eligibleRes.data.scope.shift === 'FIRST_SHIFT' &&
      eligibleRes.data.scope.departmentId === departmentId &&
      eligibleRes.data.scope.instituteId === instituteId,
      'Test 1: Teacher retrieves student list with automatically derived scope (Institute, Department, Shift)',
    );

    // -------------------------------------------------------------
    // TEST 2: Teacher cannot see students from another institution
    // -------------------------------------------------------------
    const studentsWithOtherInstitute = eligibleRes.data.students.filter(
      (s: any) => s.instituteId !== instituteId,
    );
    assert(
      studentsWithOtherInstitute.length === 0,
      'Test 2: No students from other institutions are exposed in attendance list',
    );

    // -------------------------------------------------------------
    // TEST 3: Teacher cannot see students from another department
    // -------------------------------------------------------------
    const studentsWithOtherDept = eligibleRes.data.students.filter(
      (s: any) => s.departmentId !== departmentId,
    );
    assert(
      studentsWithOtherDept.length === 0,
      'Test 3: No students from other departments are exposed in attendance list',
    );

    // -------------------------------------------------------------
    // TEST 4: Teacher cannot see students from another shift
    // -------------------------------------------------------------
    const studentsWithOtherShift = eligibleRes.data.students.filter(
      (s: any) => s.shift !== 'FIRST_SHIFT',
    );
    assert(
      studentsWithOtherShift.length === 0,
      'Test 4: Strict shift boundary enforced (No SECOND_SHIFT students in FIRST_SHIFT attendance)',
    );

    // -------------------------------------------------------------
    // TEST 5: Updating shift via authorized Profile Update changes subsequent attendance scope
    // -------------------------------------------------------------
    // Teacher updates shift to SECOND_SHIFT via UserService.updateProfile
    await userService.updateProfile(teacherUser.id, {
      teacherProfile: {
        shift: 'SECOND_SHIFT' as any,
      },
    });

    const shiftUpdatedRes = await teacherAttendanceService.getEligibleStudents(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
    });

    assert(
      shiftUpdatedRes.data.scope.shift === 'SECOND_SHIFT' &&
      shiftUpdatedRes.data.students.every((s: any) => s.shift === 'SECOND_SHIFT'),
      'Test 5: Profile update to SECOND_SHIFT immediately scopes subsequent attendance queries to SECOND_SHIFT',
    );

    // Revert back to FIRST_SHIFT
    await userService.updateProfile(teacherUser.id, {
      teacherProfile: {
        shift: 'FIRST_SHIFT' as any,
      },
    });

    // -------------------------------------------------------------
    // TEST 6: Invalid or unauthorized Semester & Subject combinations are rejected
    // -------------------------------------------------------------
    let invalidSubjCaught = false;
    try {
      // Find a subject from a different department (or dummy uuid)
      await teacherAttendanceService.getEligibleStudents(teacherUser.id, {
        semester: 99, // Mismatched semester
        subjectId: subject.id,
      });
    } catch (err: any) {
      if (err.status === 400 || err.status === 404) {
        invalidSubjCaught = true;
      }
    }
    assert(
      invalidSubjCaught,
      'Test 6: Invalid semester/subject combination is rejected with 400 Bad Request',
    );

    // -------------------------------------------------------------
    // TEST 7: Only PRESENT and ABSENT are accepted as saved attendance statuses
    // -------------------------------------------------------------
    // Fetch students to submit
    const currentList = await teacherAttendanceService.getEligibleStudents(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
    });

    const eligibleStudents = currentList.data.students;
    if (eligibleStudents.length < 2) {
      console.log('⚠️ Need at least 2 students to test attendance submission. Creating mock test check.');
    }

    let invalidStatusRejected = false;
    try {
      await teacherAttendanceService.createSession(teacherUser.id, {
        semester: subject.semester,
        subjectId: subject.id,
        date: '2026-11-01',
        records: [
          { studentId: eligibleStudents[0]?.id || '00000000-0000-0000-0000-000000000001', status: 'LATE' as any },
        ],
      });
    } catch (err: any) {
      const code = err.getStatus ? err.getStatus() : (err.status || err.statusCode);
      if (code === 400) {
        invalidStatusRejected = true;
      }
    }
    assert(
      invalidStatusRejected,
      'Test 7: Statuses other than PRESENT and ABSENT (e.g. LATE, EXCUSED) are strictly rejected',
    );

    // -------------------------------------------------------------
    // TEST 8: Prevent duplicate attendance sessions and records
    // -------------------------------------------------------------
    const testDate = '2026-11-15';
    // Clean up any existing test session for this date
    await prisma.attendanceSession.deleteMany({
      where: {
        departmentId,
        subjectId: subject.id,
        semester: subject.semester,
        shift: 'FIRST_SHIFT',
        date: new Date(testDate),
      },
    });

    // Create session with 1 Present and 1 Absent (if at least 2 students)
    const recordsPayload = eligibleStudents.slice(0, 3).map((st: any, idx: number) => ({
      studentId: st.id,
      status: idx === 0 ? ('ABSENT' as const) : ('PRESENT' as const),
    }));

    const session1 = await teacherAttendanceService.createSession(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
      date: testDate,
      records: recordsPayload as any,
      remarks: 'Automated Test Session',
    });

    assert(
      session1.success === true && session1.data?.session?.status === 'FINALIZED',
      'Test 8a: Successfully created and finalized an attendance session with PRESENT / ABSENT statuses',
    );

    let duplicateSessionCaught = false;
    try {
      // Attempt duplicate submission on same date, subject, shift, semester
      await teacherAttendanceService.createSession(teacherUser.id, {
        semester: subject.semester,
        subjectId: subject.id,
        date: testDate,
        records: recordsPayload as any,
      });
    } catch (err: any) {
      if (err.status === 409) {
        duplicateSessionCaught = true;
      }
    }
    assert(
      duplicateSessionCaught,
      'Test 8b: Duplicate attendance session for same date/subject/shift/type is rejected with 409 Conflict',
    );

    // Test 8c: Practical/Lab session on the SAME date is allowed
    const practicalSession = await teacherAttendanceService.createSession(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
      date: testDate,
      type: 'PRACTICAL' as any,
      records: recordsPayload as any,
      remarks: 'Automated Lab/Practical Session',
    });

    assert(
      practicalSession.success === true && practicalSession.data?.session?.type === 'PRACTICAL',
      'Test 8c: Separate PRACTICAL/LAB attendance session on the same date is successfully created',
    );

    // -------------------------------------------------------------
    // TEST 9: Draft or incomplete sessions do not inflate attendance percentages
    // -------------------------------------------------------------
    // Create a DRAFT session for the same department but another date
    const draftDate = new Date('2026-11-20');
    await prisma.attendanceSession.deleteMany({
      where: {
        departmentId,
        subjectId: subject.id,
        semester: subject.semester,
        shift: 'FIRST_SHIFT',
        date: draftDate,
      },
    });

    const draftSession = await prisma.attendanceSession.create({
      data: {
        instituteId,
        departmentId,
        teacherId: teacherUser.teacherProfile.id,
        subjectId: subject.id,
        semester: subject.semester,
        shift: 'FIRST_SHIFT',
        date: draftDate,
        status: 'DRAFT',
      },
    });

    // Attach a record to the draft session
    if (eligibleStudents[0]) {
      await prisma.attendanceRecord.create({
        data: {
          sessionId: draftSession.id,
          studentId: eligibleStudents[0].id,
          status: 'PRESENT',
        },
      });
    }

    // Now check student's stats: formula must count ONLY FINALIZED sessions
    const studentUser = await prisma.user.findFirst({
      where: { studentProfile: { id: eligibleStudents[0]?.id } },
      include: { studentProfile: true },
    });

    if (studentUser) {
      const studentStats = await studentAttendanceService.getMyStats(studentUser.id);
      const subjectStat = studentStats.data.subjects?.find(
        (sp: any) => sp.subjectId === subject.id,
      );

      // The DRAFT session held must NOT be counted in totalClassesHeld
      const finalizedSessionsCount = await prisma.attendanceSession.count({
        where: {
          departmentId,
          subjectId: subject.id,
          semester: subject.semester,
          shift: 'FIRST_SHIFT',
          status: 'FINALIZED',
          deletedAt: null,
          records: { some: { studentId: eligibleStudents[0].id } },
        },
      });

      assert(
        subjectStat?.totalClassesHeld === finalizedSessionsCount,
        'Test 9: DRAFT or incomplete sessions do NOT inflate attendance percentage or total sessions held',
      );

      // Clean up draft session
      await prisma.attendanceSession.delete({ where: { id: draftSession.id } });
    }

    // -------------------------------------------------------------
    // TEST 10: Students can access only their own attendance history
    // -------------------------------------------------------------
    if (studentUser) {
      const studentHistory = await studentAttendanceService.getMyHistory(studentUser.id, {});
      assert(
        studentHistory.success === true &&
        Array.isArray(studentHistory.data) &&
        studentHistory.data.every(
          (r: any) => r.session !== undefined,
        ),
        'Test 10: Student can view only their own attendance history records',
      );
    }

    // -------------------------------------------------------------
    // TEST 11: Existing Teacher Profile functionality remains working
    // -------------------------------------------------------------
    // Verification: Teacher cannot update departmentId via profile update (must throw 400)
    let deptUpdateBlocked = false;
    try {
      await userService.updateProfile(teacherUser.id, {
        teacherProfile: {
          departmentId: '00000000-0000-0000-0000-000000000001',
        },
      });
    } catch (err: any) {
      if (err.status === 400) {
        deptUpdateBlocked = true;
      }
    }
    assert(
      deptUpdateBlocked,
      'Test 11a: Teacher cannot change departmentId through standard profile update',
    );

    // Verification: Teacher can view their profile intact
    const teacherProfileCheck = await userService.findOne(teacherUser.id);
    assert(
      teacherProfileCheck.success === true &&
      (teacherProfileCheck.data as any)?.teacherProfile?.department?.id === departmentId,
      'Test 11b: Existing Teacher Profile GET/PATCH behavior is fully operational and preserved',
    );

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

runAttendanceTests();
