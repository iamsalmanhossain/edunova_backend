import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import * as XLSX from 'xlsx';
import { TeacherMarksService } from './teacher-marks.service.js';
import { StudentResultService } from '../../student/results/student-result.service.js';
import { calculateGrade } from './utils/grading.util.js';
import { ExamType, ResultPublicationStatus } from '@prisma/client';

dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter }) as any;
const mockAuditService = { logEvent: async () => {} } as any;

const marksService = new TeacherMarksService(prisma, mockAuditService);
const studentResultService = new StudentResultService(prisma);

async function runMarksAndResultTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING TEACHER MARKS & STUDENT RESULT MODULE TESTS');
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

  let createdExamId: string | null = null;
  let testStudent1: any = null;
  let testStudent2: any = null;

  try {
    // 1. Locate Test Teacher & Subject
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

    // Ensure teacher profile has shift FIRST_SHIFT
    await prisma.teacherProfile.update({
      where: { id: teacherUser.teacherProfile.id },
      data: { shift: 'FIRST_SHIFT' },
    });

    // Find a subject in this department
    const subject = await prisma.subject.findFirst({
      where: { departmentId, deletedAt: null },
    });

    if (!subject) {
      throw new Error(`No subjects found in department ${departmentId}`);
    }

    // Find two active students in teacher's scope
    const students = await prisma.studentProfile.findMany({
      where: {
        instituteId,
        departmentId,
        semester: subject.semester,
        shift: 'FIRST_SHIFT',
        deletedAt: null,
      },
      include: { user: true },
      take: 2,
    });

    if (students.length < 2) {
      // Find any students and update them to match subject semester for this test
      const anyStudents = await prisma.studentProfile.findMany({
        where: { instituteId, departmentId, shift: 'FIRST_SHIFT', deletedAt: null },
        include: { user: true },
        take: 2,
      });
      if (anyStudents.length >= 2) {
        await prisma.studentProfile.update({
          where: { id: anyStudents[0].id },
          data: { semester: subject.semester, session: '2024-2025' },
        });
        await prisma.studentProfile.update({
          where: { id: anyStudents[1].id },
          data: { semester: subject.semester, session: '2024-2025' },
        });
        testStudent1 = anyStudents[0];
        testStudent2 = anyStudents[1];
      } else {
        throw new Error('Need at least 2 students in database to run marks tests');
      }
    } else {
      testStudent1 = students[0];
      testStudent2 = students[1];
      await prisma.studentProfile.update({
        where: { id: testStudent1.id },
        data: { session: '2024-2025' },
      });
      await prisma.studentProfile.update({
        where: { id: testStudent2.id },
        data: { session: '2024-2025' },
      });
    }

    console.log(`📌 Using Teacher: ${teacherUser.name} (${teacherUser.email})`);
    console.log(`📌 Using Subject: ${subject.name} (Code: ${subject.code}, Sem: ${subject.semester})`);
    console.log(`📌 Student 1: ${testStudent1.user.name} (Roll: ${testStudent1.rollNo})`);
    console.log(`📌 Student 2: ${testStudent2.user.name} (Roll: ${testStudent2.rollNo})\n`);

    // TEST 1: Grade Calculation Unit Tests
    console.log('--- TEST GROUP 1: Grading Scale Utility (BTEB) ---');
    const gradeAplus = calculateGrade(85, 100);
    assert(gradeAplus.grade === 'A+' && gradeAplus.gradePoint === 4.0, 'Marks 85/100 produces Grade A+ (4.00)');

    const gradeA = calculateGrade(76, 100);
    assert(gradeA.grade === 'A' && gradeA.gradePoint === 3.75, 'Marks 76/100 produces Grade A (3.75)');

    const gradeAminus = calculateGrade(71, 100);
    assert(gradeAminus.grade === 'A-' && gradeAminus.gradePoint === 3.5, 'Marks 71/100 produces Grade A- (3.50)');

    const gradeF = calculateGrade(35, 100);
    assert(gradeF.grade === 'F' && gradeF.gradePoint === 0.0 && !gradeF.isPassed, 'Marks 35/100 produces Grade F (0.00, Failed)');

    let caughtInvalidMarks = false;
    try {
      calculateGrade(105, 100);
    } catch {
      caughtInvalidMarks = true;
    }
    assert(caughtInvalidMarks, 'Obtained marks > total marks correctly throws an error');

    // TEST 2: Create Exam
    console.log('\n--- TEST GROUP 2: Exam Creation & Scoping ---');
    const examName = `Automated Test Mid Term ${Date.now()}`;
    const examRes = await marksService.createExam(teacherUser.id, {
      semester: subject.semester,
      subjectId: subject.id,
      session: '2024-2025',
      name: examName,
      examType: ExamType.MID_TERM,
      totalMarks: 100,
      passMarks: 40,
      remarks: 'Automated Test Assessment',
    });

    createdExamId = examRes.exam.id;
    assert(
      Boolean(examRes.exam.id) && examRes.exam.status === ResultPublicationStatus.DRAFT,
      'Authorized teacher successfully creates an Exam in DRAFT status',
    );

    // Duplicate exam check
    let caughtDuplicateExam = false;
    try {
      await marksService.createExam(teacherUser.id, {
        semester: subject.semester,
        subjectId: subject.id,
        session: '2024-2025',
        name: examName,
        totalMarks: 100,
      });
    } catch {
      caughtDuplicateExam = true;
    }
    assert(caughtDuplicateExam, 'Duplicate exam with identical name/session is prevented');

    // TEST 3: Preload Exam Details & Student List
    console.log('\n--- TEST GROUP 3: Preload Exam Details & Eligible Students ---');
    const details = await marksService.getExamDetailsWithStudents(teacherUser.id, createdExamId);
    assert(
      details.exam.id === createdExamId && details.students.length >= 2,
      `Exam details loaded with ${details.students.length} eligible students`,
    );

    // TEST 4: Marks Entry & Validation
    console.log('\n--- TEST GROUP 4: Marks Entry & Validation ---');
    // Reject negative marks
    let caughtNegativeMarks = false;
    try {
      await marksService.enterMarks(teacherUser.id, createdExamId, {
        marks: [{ studentId: testStudent1.id, obtainedMarks: -10 }],
      });
    } catch {
      caughtNegativeMarks = true;
    }
    assert(caughtNegativeMarks, 'Negative marks are strictly rejected');

    // Reject marks exceeding total marks
    let caughtExcessiveMarks = false;
    try {
      await marksService.enterMarks(teacherUser.id, createdExamId, {
        marks: [{ studentId: testStudent1.id, obtainedMarks: 150 }],
      });
    } catch {
      caughtExcessiveMarks = true;
    }
    assert(caughtExcessiveMarks, 'Marks exceeding total marks are strictly rejected');

    // Valid batch marks entry
    const entryRes = await marksService.enterMarks(teacherUser.id, createdExamId, {
      marks: [
        { studentId: testStudent1.id, obtainedMarks: 85, remarks: 'Excellent performance' },
        { studentId: testStudent2.id, obtainedMarks: 65, remarks: 'Good' },
      ],
      publishImmediately: false,
    });
    assert(entryRes.savedCount === 2, 'Batch marks entry succeeds for 2 students');

    // Verify marks saved in DB with correct percentage & grade
    const savedMark1 = await prisma.studentMark.findUnique({
      where: { examId_studentId: { examId: createdExamId, studentId: testStudent1.id } },
    });
    assert(
      savedMark1?.obtainedMarks === 85 && savedMark1?.grade === 'A+' && savedMark1?.gradePoint === 4.0,
      'Student 1 mark saved in DB with A+ and 4.00 Grade Point',
    );

    // TEST 5: Update Single Mark
    console.log('\n--- TEST GROUP 5: Update Single Student Mark ---');
    const updateRes = await marksService.updateSingleMark(
      teacherUser.id,
      createdExamId,
      testStudent2.id,
      { obtainedMarks: 78, remarks: 'Upgraded after review' },
    );
    assert(
      updateRes.mark.obtainedMarks === 78 && updateRes.mark.grade === 'A' && updateRes.mark.gradePoint === 3.75,
      'Teacher updates student mark from 65 to 78, grade recalculates to A (3.75 GP)',
    );

    // TEST 6: Template Download (Excel & CSV)
    console.log('\n--- TEST GROUP 6: Download Import Template ---');
    const xlsxTemplate = await marksService.getImportTemplate(teacherUser.id, createdExamId, 'xlsx');
    assert(
      Buffer.isBuffer(xlsxTemplate.buffer) && xlsxTemplate.buffer.length > 0 && xlsxTemplate.fileName.endsWith('.xlsx'),
      'Teacher downloads sample import template in Excel (.xlsx) format',
    );

    const csvTemplate = await marksService.getImportTemplate(teacherUser.id, createdExamId, 'csv');
    assert(
      Buffer.isBuffer(csvTemplate.buffer) && csvTemplate.buffer.length > 0 && csvTemplate.fileName.endsWith('.csv'),
      'Teacher downloads sample import template in CSV format',
    );

    // TEST 7: Bulk Import Preview & Confirm
    console.log('\n--- TEST GROUP 7: Bulk Import File Parsing & Validation ---');
    // Create an in-memory workbook with valid and invalid rows
    const wb = XLSX.utils.book_new();
    const importData = [
      ['Roll No', 'Student Name', 'Student ID', 'Total Marks', 'Obtained Marks', 'Remarks'],
      [testStudent1.rollNo, testStudent1.user.name, testStudent1.id, 100, 92, 'Imported from Excel'],
      ['FAKE_ROLL_99999', 'Fake Student', '00000000-0000-0000-0000-000000000000', 100, 50, 'Invalid'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(importData);
    XLSX.utils.book_append_sheet(wb, ws, 'Marks');
    const testFileBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const preview = await marksService.previewImport(teacherUser.id, createdExamId, testFileBuffer);
    assert(
      preview.summary.validCount === 1 && preview.summary.invalidCount === 1,
      'Import preview correctly detects 1 valid student row and 1 invalid row',
    );

    // Confirm import with valid rows
    const confirmRes = await marksService.confirmImport(teacherUser.id, createdExamId, {
      updateExisting: true,
      records: [{ studentId: testStudent1.id, obtainedMarks: 92, remarks: 'Imported valid record' }],
    });
    assert(confirmRes.summary.totalProcessed === 1, 'Confirm import saves records in a safe transaction');

    // TEST 8: PDF Result Sheet Downloads
    console.log('\n--- TEST GROUP 8: PDF & Excel Result Sheet Generation ---');
    const classPdfBuffer = await marksService.downloadClassResultPdf(teacherUser.id, createdExamId);
    assert(
      Buffer.isBuffer(classPdfBuffer) && classPdfBuffer.toString('utf8', 0, 4) === '%PDF',
      'Teacher downloads complete class result sheet as a valid multi-page PDF',
    );

    const studentPdfBuffer = await marksService.downloadStudentResultPdf(
      teacherUser.id,
      createdExamId,
      testStudent1.id,
    );
    assert(
      Buffer.isBuffer(studentPdfBuffer) && studentPdfBuffer.toString('utf8', 0, 4) === '%PDF',
      'Teacher downloads individual student transcript / report card PDF',
    );

    // TEST 9: Excel Result Sheet Download
    const classExcelRes = await marksService.downloadClassResultExcel(teacherUser.id, createdExamId);
    assert(
      Buffer.isBuffer(classExcelRes.buffer) && classExcelRes.fileName.endsWith('.xlsx'),
      'Teacher downloads complete class result sheet as an Excel file (.xlsx)',
    );

    // TEST 10: Result Publication & Student Access Control
    console.log('\n--- TEST GROUP 10: Student Privacy & Publication Workflow ---');
    // While in DRAFT status:
    const draftResults = await studentResultService.getMyResults(testStudent1.userId, {});
    assert(
      !draftResults.results.some((r) => r.examId === createdExamId),
      'Student CANNOT see results while in DRAFT (unpublished) status',
    );

    let caughtDraftDetails = false;
    try {
      await studentResultService.getMyResultDetails(testStudent1.userId, createdExamId);
    } catch {
      caughtDraftDetails = true;
    }
    assert(caughtDraftDetails, 'Student querying draft result details returns 404 NotFound');

    // Teacher Publishes Result
    const publishRes = await marksService.updatePublicationStatus(teacherUser.id, createdExamId, {
      status: ResultPublicationStatus.PUBLISHED,
    });
    assert(publishRes.status === ResultPublicationStatus.PUBLISHED, 'Teacher successfully publishes exam results');

    // Now student should see published result
    const publishedResults = await studentResultService.getMyResults(testStudent1.userId, {});
    assert(
      publishedResults.results.length >= 1 && publishedResults.results.some((r) => r.examId === createdExamId),
      'Student can view their own results once PUBLISHED',
    );

    // Student can download their own published PDF
    const myPdfBuffer = await studentResultService.downloadMyResultPdf(testStudent1.userId, createdExamId);
    assert(
      Buffer.isBuffer(myPdfBuffer) && myPdfBuffer.toString('utf8', 0, 4) === '%PDF',
      'Student can download their own published result report card as PDF',
    );

    // Student CANNOT access another student's result details
    // Even if student 2 calls for student 1's marks, getMyResultDetails uses authenticated context
    const student2Details = await studentResultService.getMyResultDetails(testStudent2.userId, createdExamId);
    assert(
      student2Details.obtainedMarks === 78,
      'Student 2 only receives their own marks (78), never another student’s marks',
    );

    // Teacher unpublishes result back to DRAFT
    await marksService.updatePublicationStatus(teacherUser.id, createdExamId, {
      status: ResultPublicationStatus.DRAFT,
    });
    const afterUnpublish = await studentResultService.getMyResults(testStudent1.userId, {});
    assert(
      afterUnpublish.results.every((r) => r.examId !== createdExamId),
      'After unpublishing to DRAFT, results are instantly hidden from student',
    );
  } catch (err: any) {
    console.error('❌ Test execution error:', err.message);
    if (err.stack) console.error(err.stack);
    failed++;
  } finally {
    // Cleanup created test exam and marks
    if (createdExamId) {
      await prisma.studentMark.deleteMany({ where: { examId: createdExamId } }).catch(() => {});
      await prisma.exam.delete({ where: { id: createdExamId } }).catch(() => {});
      console.log(`\n🧹 Cleaned up test exam: ${createdExamId}`);
    }
    await prisma.$disconnect();
  }

  console.log('\n====================================================');
  console.log(`🏁 TEST RUN COMPLETE: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runMarksAndResultTests();
