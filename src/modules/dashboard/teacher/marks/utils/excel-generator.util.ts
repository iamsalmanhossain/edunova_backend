import ExcelJS from 'exceljs';

/**
 * Sanitize strings to prevent CSV/Formula injection attacks
 */
function sanitizeCell(val: any): any {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (['=', '+', '-', '@', '\t', '\r'].some((char) => trimmed.startsWith(char))) {
      return `'${val}`;
    }
  }
  return val;
}

export interface StudentTemplateRow {
  rollNo: string;
  name: string;
  studentId: string;
}

/**
 * Generate Sample Marks Import Template (CSV or XLSX)
 */
export async function generateTemplate(
  students: StudentTemplateRow[],
  totalMarks: number,
  format: 'xlsx' | 'csv' = 'xlsx',
): Promise<Buffer> {
  if (format === 'csv') {
    const headers = 'Roll No,Student Name,Student ID,Total Marks,Obtained Marks,Remarks\n';
    const lines = students.map((s) =>
      `"${s.rollNo || ''}","${s.name || ''}","${s.studentId || ''}",${totalMarks},,""`
    );
    return Buffer.from(headers + lines.join('\n'), 'utf-8');
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Marks_Template');
  ws.views = [{ showGridLines: true }];

  const headers = ['Roll No', 'Student Name', 'Student ID', 'Total Marks', 'Obtained Marks', 'Remarks'];
  const headerRow = ws.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF103663' },
    };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  students.forEach((s) => {
    const row = ws.addRow([
      sanitizeCell(s.rollNo || ''),
      sanitizeCell(s.name || ''),
      sanitizeCell(s.studentId || ''),
      totalMarks,
      '',
      '',
    ]);
    row.height = 20;
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(6).alignment = { horizontal: 'left', vertical: 'middle' };
  });

  ws.columns = [
    { width: 16 },
    { width: 30 },
    { width: 38 },
    { width: 14 },
    { width: 16 },
    { width: 25 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export interface ExportExamData {
  examName: string;
  examType: string;
  subjectName: string;
  subjectCode: string;
  departmentName: string;
  semester: number;
  shift: string;
  session: string;
  totalMarks: number;
  passMarks?: number | null;
  instituteName: string;
  status: string;
  teacherName?: string;
}

export interface ExportMarkRow {
  rollNo: string;
  studentName: string;
  studentId: string;
  obtainedMarks: number | null;
  totalMarks: number;
  percentage: number | null;
  grade: string | null;
  gradePoint: number | null;
  remarks: string | null;
  status: string;
}

/**
 * Generate Complete Class Result Sheet as Excel (.xlsx)
 * Designed to mirror the exact styling layout:
 * - Dark Navy Blue Header Banner (#103663)
 * - Light Slate Subtitle Strip (#E2E8F0)
 * - Elegant 2-Column Metadata Grid
 * - Soft Blue Summary Metrics Bar (#DBEAFE)
 * - Dark Navy Table Header with crisp white text
 * - Green/Red/Yellow styled Result Status Badges
 * - Clean thin cell borders and vertical padding
 */
export async function generateClassResultExcel(
  exam: ExportExamData,
  records: ExportMarkRow[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Class_Result_Sheet');
  ws.views = [{ showGridLines: true }];

  // Calculations
  const totalCount = records.length;
  const evaluated = records.filter((r) => r.obtainedMarks != null);
  const passedCount = evaluated.filter((r) => r.grade !== 'F').length;
  const failedCount = evaluated.length - passedCount;
  const passRate = evaluated.length > 0 ? Math.round((passedCount / evaluated.length) * 100) : 0;
  const totalScore = evaluated.reduce((sum, r) => sum + (r.obtainedMarks || 0), 0);
  const classAvg = evaluated.length > 0 ? (totalScore / evaluated.length).toFixed(0) : '0';
  const cleanShift = (exam.shift || '').replace(/_/g, ' ');

  // Row 1: Institution Title Banner
  ws.mergeCells('A1:J1');
  const r1 = ws.getCell('A1');
  r1.value = sanitizeCell(exam.instituteName || 'Edunova Academic Management System');
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF103663' } };
  r1.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 36;

  // Row 2: Header Title Strip
  ws.mergeCells('A2:J2');
  const r2 = ws.getCell('A2');
  r2.value = 'ACADEMIC EVALUATION & TABULATION RESULT SHEET';
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  r2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  // Row 3: Assessment Subtitle
  ws.mergeCells('A3:J3');
  const r3 = ws.getCell('A3');
  r3.value = `Assessment: ${sanitizeCell(exam.examName)} (${exam.examType}) — Official Academic Record`;
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  r3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 20;

  // Row 4: Spacer
  ws.getRow(4).height = 10;

  // Row 5: Metadata Row 1 (Department & Semester / Shift)
  const setMetaLabel = (cell: ExcelJS.Cell, val: string) => {
    cell.value = val;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
  };
  const setMetaValue = (cell: ExcelJS.Cell, val: string, color = 'FF0F172A', bold = false) => {
    cell.value = val;
    cell.font = { name: 'Calibri', size: 10, bold, color: { argb: color } };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
  };

  setMetaLabel(ws.getCell('A5'), 'Department:');
  ws.mergeCells('B5:D5');
  setMetaValue(ws.getCell('B5'), sanitizeCell(exam.departmentName));

  setMetaLabel(ws.getCell('E5'), 'Semester & Shift:');
  ws.mergeCells('F5:J5');
  setMetaValue(ws.getCell('F5'), `${exam.semester}nd Semester | ${cleanShift}`);
  ws.getRow(5).height = 22;

  // Row 6: Metadata Row 2 (Subject & Total Marks)
  setMetaLabel(ws.getCell('A6'), 'Subject:');
  ws.mergeCells('B6:D6');
  setMetaValue(ws.getCell('B6'), `${sanitizeCell(exam.subjectName)} (${exam.subjectCode})`);

  setMetaLabel(ws.getCell('E6'), 'Total Marks:');
  ws.mergeCells('F6:J6');
  setMetaValue(ws.getCell('F6'), `${exam.totalMarks} (Pass Marks: ${exam.passMarks ?? '40'})`);
  ws.getRow(6).height = 22;

  // Row 7: Metadata Row 3 (Session & Result Status)
  setMetaLabel(ws.getCell('A7'), 'Academic Session:');
  ws.mergeCells('B7:D7');
  setMetaValue(ws.getCell('B7'), sanitizeCell(exam.session));

  setMetaLabel(ws.getCell('E7'), 'Result Status:');
  ws.mergeCells('F7:J7');
  const isPub = exam.status === 'PUBLISHED';
  setMetaValue(ws.getCell('F7'), sanitizeCell(exam.status), isPub ? 'FF15803D' : 'FFD97706', true);
  ws.getRow(7).height = 22;

  // Row 8: Spacer
  ws.getRow(8).height = 10;

  // Row 9: Class Summary Strip
  ws.mergeCells('A9:J9');
  const r9 = ws.getCell('A9');
  r9.value = `CLASS SUMMARY  |  Total Students: ${totalCount}  |  Evaluated: ${evaluated.length}  |  Passed: ${passedCount}  |  Failed: ${failedCount}  |  Pass Rate: ${passRate}%  |  Class Average: ${classAvg}/${exam.totalMarks}`;
  r9.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  r9.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E3A8A' } };
  r9.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  ws.getRow(9).height = 24;

  // Row 10: Spacer
  ws.getRow(10).height = 10;

  // Row 11: Table Header Row
  const tableHeaders = [
    'SL',
    'Roll No',
    'Student Name',
    'Total Marks',
    'Obtained Marks',
    'Percentage (%)',
    'Letter Grade',
    'Grade Point',
    'Result Status',
    'Teacher Remarks',
  ];

  const headerRow = ws.getRow(11);
  headerRow.height = 28;
  tableHeaders.forEach((h, idx) => {
    const colNumber = idx + 1;
    const cell = headerRow.getCell(colNumber);
    cell.value = h;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF103663' } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = {
      horizontal: colNumber === 3 || colNumber === 10 ? 'left' : 'center',
      vertical: 'middle',
      ...(colNumber === 3 || colNumber === 10 ? { indent: 1 } : {}),
    };
  });

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };

  // Row 12+: Data Rows
  if (records.length === 0) {
    ws.mergeCells('A12:J12');
    const emptyCell = ws.getCell('A12');
    emptyCell.value = 'No student marks records entered for this examination yet.';
    emptyCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(12).height = 24;
  } else {
    records.forEach((r, idx) => {
      const rowNum = 12 + idx;
      const dataRow = ws.getRow(rowNum);
      dataRow.height = 24;

      const isEven = idx % 2 === 0;
      const rowBgColor = isEven ? 'FFFFFFFF' : 'FFF8FAFC';
      const isPassed = r.grade !== 'F';

      // 1. SL
      const c1 = dataRow.getCell(1);
      c1.value = idx + 1;
      c1.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
      c1.alignment = { horizontal: 'center', vertical: 'middle' };

      // 2. Roll No
      const c2 = dataRow.getCell(2);
      c2.value = sanitizeCell(r.rollNo || 'N/A');
      c2.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      c2.alignment = { horizontal: 'center', vertical: 'middle' };

      // 3. Student Name
      const c3 = dataRow.getCell(3);
      c3.value = sanitizeCell(r.studentName);
      c3.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      c3.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      // 4. Total Marks
      const c4 = dataRow.getCell(4);
      c4.value = r.totalMarks;
      c4.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
      c4.alignment = { horizontal: 'center', vertical: 'middle' };

      // 5. Obtained Marks
      const c5 = dataRow.getCell(5);
      c5.value = r.obtainedMarks != null ? r.obtainedMarks : 'Absent';
      c5.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: isPassed ? 'FF15803D' : 'FFDC2626' },
      };
      c5.alignment = { horizontal: 'center', vertical: 'middle' };

      // 6. Percentage
      const c6 = dataRow.getCell(6);
      c6.value = r.percentage != null ? `${r.percentage.toFixed(1)}%` : '-';
      c6.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF334155' } };
      c6.alignment = { horizontal: 'center', vertical: 'middle' };

      // 7. Letter Grade
      const c7 = dataRow.getCell(7);
      c7.value = r.grade ?? '-';
      c7.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: isPassed ? 'FF15803D' : 'FFDC2626' },
      };
      c7.alignment = { horizontal: 'center', vertical: 'middle' };

      // 8. Grade Point
      const c8 = dataRow.getCell(8);
      c8.value = r.gradePoint != null ? r.gradePoint.toFixed(2) : '-';
      c8.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      c8.alignment = { horizontal: 'center', vertical: 'middle' };

      // 9. Result Status (Styled Badge exactly as shown in reference)
      const c9 = dataRow.getCell(9);
      if (r.obtainedMarks != null) {
        if (isPassed) {
          c9.value = 'PASS';
          c9.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          c9.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF15803D' } };
        } else {
          c9.value = 'FAIL';
          c9.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          c9.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFDC2626' } };
        }
      } else {
        c9.value = 'PENDING';
        c9.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        c9.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFB45309' } };
      }
      c9.alignment = { horizontal: 'center', vertical: 'middle' };

      // 10. Remarks
      const c10 = dataRow.getCell(10);
      c10.value = sanitizeCell(r.remarks || '');
      c10.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
      c10.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      // Apply row background and borders across all cells
      for (let col = 1; col <= 10; col++) {
        const cell = dataRow.getCell(col);
        if (col !== 9) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBgColor } };
        }
        cell.border = thinBorder;
      }
    });
  }

  // Column Widths
  ws.columns = [
    { width: 8 },  // Col A: SL
    { width: 16 }, // Col B: Roll No
    { width: 32 }, // Col C: Student Name
    { width: 14 }, // Col D: Total Marks
    { width: 16 }, // Col E: Obtained Marks
    { width: 16 }, // Col F: Percentage (%)
    { width: 14 }, // Col G: Letter Grade
    { width: 14 }, // Col H: Grade Point
    { width: 18 }, // Col I: Result Status
    { width: 28 }, // Col J: Teacher Remarks
  ];

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
