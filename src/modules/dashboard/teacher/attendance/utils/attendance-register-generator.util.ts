import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';

export interface AttendanceRegisterStudent {
  studentId: string;
  rollNo: string;
  name: string;
  statuses: Record<string, string>; // sessionDateKey -> 'PRESENT' | 'ABSENT' | '-'
  totalPresent: number;
  totalAbsent: number;
  percentage: number;
}

export interface AttendanceRegisterSessionInfo {
  id: string;
  dateStr: string; // '2026-10-15'
  type: string;    // 'THEORY' | 'PRACTICAL'
}

export interface AttendanceRegisterData {
  instituteName: string;
  departmentName: string;
  subjectName: string;
  subjectCode: string;
  semester: number;
  shift: string;
  session?: string;
  startDate?: string;
  endDate?: string;
  teacherName: string;
  sessions: AttendanceRegisterSessionInfo[];
  students: AttendanceRegisterStudent[];
  totalHeld: number;
}

/**
 * 1. Generate Attendance Register Excel Spreadsheet
 */
export function generateAttendanceRegisterExcel(data: AttendanceRegisterData): Buffer {
  const wb = XLSX.utils.book_new();

  const titleRows = [
    [data.instituteName],
    [`Department: ${data.departmentName} | Semester: ${data.semester} | Shift: ${data.shift}`],
    [`Subject: ${data.subjectName} (${data.subjectCode}) | Teacher: ${data.teacherName}`],
    [`Period: ${data.startDate || 'Start'} to ${data.endDate || 'End'} | Total Classes Held: ${data.totalHeld}`],
    [], // Blank separator row
  ];

  // Header row
  const sessionHeaders = data.sessions.map((s) => `${s.dateStr} (${s.type === 'PRACTICAL' ? 'P' : 'T'})`);
  const headers = ['SL', 'Roll No', 'Student Name', ...sessionHeaders, 'Total Held', 'Present', 'Absent', 'Attendance %'];

  const rows = data.students.map((st, idx) => {
    const sessionCols = data.sessions.map((s) => {
      const status = st.statuses[s.id] || st.statuses[s.dateStr];
      if (status === 'PRESENT') return 'P';
      if (status === 'ABSENT') return 'A';
      return '-';
    });
    return [
      idx + 1,
      st.rollNo,
      st.name,
      ...sessionCols,
      data.totalHeld,
      st.totalPresent,
      st.totalAbsent,
      `${st.percentage.toFixed(1)}%`,
    ];
  });

  const fullSheetData = [...titleRows, headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(fullSheetData);

  // Column widths
  ws['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 24 },
    ...data.sessions.map(() => ({ wch: 15 })),
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 14 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Attendance_Register');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * 2. Generate Attendance Register PDF Document (Landscape)
 */
export function generateAttendanceRegisterPdf(data: AttendanceRegisterData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 0, left: 36, right: 36 },
      bufferPages: true,
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const pageWidth = 841.89; // Landscape A4 width
    const pageHeight = 595.28;
    const margin = 36;
    const contentWidth = pageWidth - margin * 2;

    const renderHeader = () => {
      doc.save();
      doc.rect(margin, margin, contentWidth, 68).fill('#0F172A');

      doc.fillColor('#FFFFFF').fontSize(14).font('Helvetica-Bold')
        .text(data.instituteName, margin, margin + 10, { align: 'center', width: contentWidth });

      doc.fontSize(10).font('Helvetica')
        .text(
          `Dept: ${data.departmentName}  |  Semester: ${data.semester}  |  Shift: ${data.shift}  |  Teacher: ${data.teacherName}`,
          margin,
          margin + 28,
          { align: 'center', width: contentWidth },
        );

      doc.fontSize(9).font('Helvetica-Bold').fillColor('#38BDF8')
        .text(
          `ATTENDANCE REGISTER: ${data.subjectName} (${data.subjectCode})   [ Total Classes Held: ${data.totalHeld} ]`,
          margin,
          margin + 46,
          { align: 'center', width: contentWidth },
        );

      doc.restore();
    };

    renderHeader();

    let currentY = margin + 80;

    // Render table
    const renderTableHeaders = (y: number) => {
      doc.save();
      doc.rect(margin, y, contentWidth, 20).fill('#1E293B');
      doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');

      doc.text('SL', margin + 4, y + 6, { width: 24, align: 'left' });
      doc.text('Roll No', margin + 30, y + 6, { width: 60, align: 'left' });
      doc.text('Student Name', margin + 95, y + 6, { width: 140, align: 'left' });

      // If sessions are up to 15, list individual sessions, otherwise show summary
      const maxSessionsDisplay = Math.min(15, data.sessions.length);
      const sessionColWidth = Math.max(22, Math.floor(360 / Math.max(1, maxSessionsDisplay)));
      let sx = margin + 240;

      for (let i = 0; i < maxSessionsDisplay; i++) {
        const s = data.sessions[i];
        const dateShort = s.dateStr.slice(5); // '10-15'
        doc.text(`${dateShort}`, sx, y + 6, { width: sessionColWidth, align: 'center' });
        sx += sessionColWidth;
      }

      // Summary columns at the right edge
      const rightStart = margin + contentWidth;
      doc.text('Held', rightStart - 160, y + 6, { width: 40, align: 'center' });
      doc.text('Present', rightStart - 120, y + 6, { width: 40, align: 'center' });
      doc.text('Absent', rightStart - 80, y + 6, { width: 40, align: 'center' });
      doc.text('%', rightStart - 40, y + 6, { width: 40, align: 'center' });

      doc.restore();
      return y + 22;
    };

    currentY = renderTableHeaders(currentY);

    const maxSessionsDisplay = Math.min(15, data.sessions.length);
    const sessionColWidth = Math.max(22, Math.floor(360 / Math.max(1, maxSessionsDisplay)));

    data.students.forEach((st, idx) => {
      // Check pagination (Landscape A4 height is 595.28 pt)
      if (currentY + 18 > pageHeight - 32) {
        doc.addPage({
          size: 'A4',
          layout: 'landscape',
          margins: { top: 28, bottom: 0, left: 36, right: 36 },
        });
        renderHeader();
        currentY = renderTableHeaders(margin + 80);
      }

      const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(margin, currentY, contentWidth, 18).fill(rowBg);

      doc.fillColor('#0F172A').fontSize(8).font('Helvetica');
      doc.text(String(idx + 1), margin + 4, currentY + 5, { width: 24, lineBreak: false });
      const cleanRoll = String(st.rollNo || '').replace(/^#+/, '');
      doc.font('Helvetica-Bold').text(cleanRoll, margin + 30, currentY + 5, { width: 60, lineBreak: false });
      doc.font('Helvetica').text(st.name, margin + 95, currentY + 5, { width: 140, ellipsis: true, lineBreak: false });

      let sx = margin + 240;
      for (let i = 0; i < maxSessionsDisplay; i++) {
        const s = data.sessions[i];
        const status = st.statuses[s.id] || st.statuses[s.dateStr];
        if (status === 'PRESENT') {
          doc.fillColor('#16A34A').font('Helvetica-Bold').text('P', sx, currentY + 5, { width: sessionColWidth, align: 'center', lineBreak: false });
        } else if (status === 'ABSENT') {
          doc.fillColor('#DC2626').font('Helvetica-Bold').text('A', sx, currentY + 5, { width: sessionColWidth, align: 'center', lineBreak: false });
        } else {
          doc.fillColor('#94A3B8').font('Helvetica').text('-', sx, currentY + 5, { width: sessionColWidth, align: 'center', lineBreak: false });
        }
        sx += sessionColWidth;
      }

      const rightStart = margin + contentWidth;
      doc.fillColor('#0F172A').font('Helvetica');
      doc.text(String(data.totalHeld), rightStart - 160, currentY + 5, { width: 40, align: 'center', lineBreak: false });
      doc.fillColor('#16A34A').text(String(st.totalPresent), rightStart - 120, currentY + 5, { width: 40, align: 'center', lineBreak: false });
      doc.fillColor('#DC2626').text(String(st.totalAbsent), rightStart - 80, currentY + 5, { width: 40, align: 'center', lineBreak: false });

      // Percentage color
      const pctColor = st.percentage >= 80 ? '#16A34A' : st.percentage >= 60 ? '#D97706' : '#DC2626';
      doc.fillColor(pctColor).font('Helvetica-Bold').text(`${st.percentage.toFixed(0)}%`, rightStart - 40, currentY + 5, { width: 40, align: 'center', lineBreak: false });

      currentY += 18;
    });

    // Add page numbering on all pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#64748B').text(
        `Page ${i + 1} of ${range.count}  |  Generated on ${new Date().toLocaleDateString('en-GB')}  |  Edunova Academic Management System`,
        margin,
        pageHeight - 20,
        { align: 'center', width: contentWidth, lineBreak: false },
      );
    }

    doc.end();
  });
}
