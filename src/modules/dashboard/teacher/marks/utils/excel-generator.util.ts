import * as XLSX from 'xlsx';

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
export function generateTemplate(
  students: StudentTemplateRow[],
  totalMarks: number,
  format: 'xlsx' | 'csv' = 'xlsx',
): Buffer {
  const headers = ['Roll No', 'Student Name', 'Student ID', 'Total Marks', 'Obtained Marks', 'Remarks'];

  const rows = students.map((s) => [
    sanitizeCell(s.rollNo || ''),
    sanitizeCell(s.name || ''),
    sanitizeCell(s.studentId || ''),
    totalMarks,
    '', // Empty for teacher to fill
    '', // Remarks optional
  ]);

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);

  // Set column widths
  worksheet['!cols'] = [
    { wch: 15 }, // Roll No
    { wch: 25 }, // Student Name
    { wch: 38 }, // Student ID
    { wch: 12 }, // Total Marks
    { wch: 15 }, // Obtained Marks
    { wch: 25 }, // Remarks
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Marks_Template');

  const bookType = format === 'csv' ? 'csv' : 'xlsx';
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType });
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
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
 */
export function generateClassResultExcel(
  exam: ExportExamData,
  records: ExportMarkRow[],
): Buffer {
  const wb = XLSX.utils.book_new();

  // Metadata block at top
  const titleRows = [
    [sanitizeCell(exam.instituteName)],
    [`Result Sheet - ${sanitizeCell(exam.examName)} (${exam.examType})`],
    [
      `Department: ${sanitizeCell(exam.departmentName)}`,
      `Semester: ${exam.semester}`,
      `Shift: ${exam.shift}`,
      `Session: ${exam.session}`,
    ],
    [
      `Subject: ${sanitizeCell(exam.subjectName)} (${exam.subjectCode})`,
      `Total Marks: ${exam.totalMarks}`,
      `Pass Marks: ${exam.passMarks ?? 'N/A'}`,
      `Status: ${exam.status}`,
    ],
    [], // Blank separator row
  ];

  // Table header
  const tableHeaders = [
    'SL',
    'Roll No',
    'Student Name',
    'Total Marks',
    'Obtained Marks',
    'Percentage (%)',
    'Grade',
    'Grade Point',
    'Status',
    'Remarks',
  ];

  const dataRows = records.map((r, index) => [
    index + 1,
    sanitizeCell(r.rollNo || 'N/A'),
    sanitizeCell(r.studentName),
    r.totalMarks,
    r.obtainedMarks != null ? r.obtainedMarks : 'Absent/Pending',
    r.percentage != null ? `${r.percentage}%` : '-',
    r.grade ?? '-',
    r.gradePoint != null ? r.gradePoint.toFixed(2) : '-',
    r.status,
    sanitizeCell(r.remarks || ''),
  ]);

  const allRows = [...titleRows, tableHeaders, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(allRows);

  ws['!cols'] = [
    { wch: 6 },  // SL
    { wch: 14 }, // Roll No
    { wch: 25 }, // Student Name
    { wch: 12 }, // Total Marks
    { wch: 15 }, // Obtained Marks
    { wch: 15 }, // Percentage
    { wch: 8 },  // Grade
    { wch: 12 }, // Grade Point
    { wch: 12 }, // Status
    { wch: 25 }, // Remarks
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Results');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}
