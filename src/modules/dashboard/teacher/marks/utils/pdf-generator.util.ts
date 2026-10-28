import PDFDocument from 'pdfkit';

export interface StudentResultPdfData {
  instituteName: string;
  instituteAddress?: string;
  studentName: string;
  rollNo: string;
  registrationNo?: string;
  departmentName: string;
  semester: number;
  shift: string;
  session: string;
  examName: string;
  examType: string;
  subjectName: string;
  subjectCode: string;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  remarks?: string;
  status: string;
  publishedAt?: Date | string | null;
  teacherName: string;
}

export interface ClassResultPdfRecord {
  sl: number;
  rollNo: string;
  studentName: string;
  obtainedMarks: number | null;
  percentage: number | null;
  grade: string | null;
  gradePoint: number | null;
  status: string;
}

export interface ClassResultPdfData {
  instituteName: string;
  instituteAddress?: string;
  departmentName: string;
  semester: number;
  shift: string;
  session: string;
  examName: string;
  examType: string;
  subjectName: string;
  subjectCode: string;
  totalMarks: number;
  passMarks?: number | null;
  status: string;
  teacherName: string;
  records: ClassResultPdfRecord[];
}

/**
 * Generate Individual Student Result Sheet / Report Card (PDF)
 */
export async function generateStudentResultPdf(data: StudentResultPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Header Banner
      doc.rect(45, 45, 505, 75).fill('#1e293b');
      doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold')
        .text(data.instituteName, 55, 60, { width: 485, align: 'center' });
      
      doc.fontSize(10).font('Helvetica')
        .text('STUDENT ACADEMIC TRANSCRIPT / GRADE REPORT', 55, 85, { width: 485, align: 'center' });
      doc.fontSize(9).fillColor('#94a3b8')
        .text(`Exam: ${data.examName} (${data.examType})`, 55, 100, { width: 485, align: 'center' });

      doc.moveDown(3);

      // Student Info Box
      const infoTop = 135;
      doc.rect(45, infoTop, 505, 95).strokeColor('#cbd5e1').lineWidth(1).stroke();

      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold');
      doc.text('Student Details', 55, infoTop + 10);
      doc.font('Helvetica').fontSize(9).fillColor('#334155');

      doc.text(`Name: ${data.studentName}`, 55, infoTop + 28);
      doc.text(`Roll No: ${data.rollNo || 'N/A'}`, 55, infoTop + 44);
      doc.text(`Reg No: ${data.registrationNo || 'N/A'}`, 55, infoTop + 60);
      doc.text(`Session: ${data.session}`, 55, infoTop + 76);

      doc.text(`Department: ${data.departmentName}`, 300, infoTop + 28);
      doc.text(`Semester: ${data.semester}th`, 300, infoTop + 44);
      doc.text(`Shift: ${data.shift}`, 300, infoTop + 60);
      doc.text(`Status: ${data.status}`, 300, infoTop + 76);

      // Academic Performance Table
      const tableTop = 245;
      doc.rect(45, tableTop, 505, 24).fill('#f1f5f9');
      doc.strokeColor('#cbd5e1').rect(45, tableTop, 505, 24).stroke();

      doc.fillColor('#1e293b').fontSize(9).font('Helvetica-Bold');
      doc.text('Subject', 55, tableTop + 7);
      doc.text('Code', 220, tableTop + 7);
      doc.text('Total', 280, tableTop + 7);
      doc.text('Obtained', 340, tableTop + 7);
      doc.text('Percentage', 410, tableTop + 7);
      doc.text('Grade', 475, tableTop + 7);
      doc.text('GP', 520, tableTop + 7);

      // Table Row
      const rowY = tableTop + 24;
      doc.rect(45, rowY, 505, 28).strokeColor('#e2e8f0').stroke();
      doc.fillColor('#334155').font('Helvetica').fontSize(9);
      doc.text(data.subjectName, 55, rowY + 9, { width: 160, ellipsis: true });
      doc.text(data.subjectCode, 220, rowY + 9);
      doc.text(data.totalMarks.toString(), 280, rowY + 9);
      doc.font('Helvetica-Bold').fillColor(data.grade === 'F' ? '#dc2626' : '#16a34a')
        .text(data.obtainedMarks.toString(), 340, rowY + 9);
      doc.font('Helvetica').fillColor('#334155')
        .text(`${data.percentage}%`, 410, rowY + 9);
      doc.font('Helvetica-Bold').fillColor(data.grade === 'F' ? '#dc2626' : '#0f172a')
        .text(data.grade, 475, rowY + 9);
      doc.text(data.gradePoint.toFixed(2), 520, rowY + 9);

      // Summary Card
      const summaryTop = rowY + 50;
      doc.rect(45, summaryTop, 505, 60).fill('#f8fafc');
      doc.strokeColor('#cbd5e1').rect(45, summaryTop, 505, 60).stroke();

      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
      doc.text('Result Summary:', 55, summaryTop + 12);

      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      doc.text(`Grade Point Average (GPA): ${data.gradePoint.toFixed(2)}`, 55, summaryTop + 32);
      doc.text(`Letter Grade: ${data.grade}`, 250, summaryTop + 32);
      const isPassed = data.grade !== 'F';
      doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
      doc.text(`Final Result: ${isPassed ? 'PASSED' : 'FAILED'}`, 410, summaryTop + 32);

      if (data.remarks) {
        doc.moveDown(1);
        doc.fillColor('#64748b').font('Helvetica-Oblique').fontSize(8.5)
          .text(`Teacher Remarks: "${data.remarks}"`, 55, summaryTop + 75);
      }

      // Grading Scale Guide (BTEB Standard)
      const scaleTop = 410;
      doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8.5)
        .text('Grading Scale Reference (BTEB / Polytechnic Standard):', 45, scaleTop);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text('80-100%: A+ (4.00) | 75-79%: A (3.75) | 70-74%: A- (3.50) | 65-69%: B+ (3.25) | 60-64%: B (3.00) | 55-59%: B- (2.75) | 50-54%: C+ (2.50) | 45-49%: C (2.25) | 40-44%: D (2.00) | Below 40%: F (0.00)', 45, scaleTop + 14, { width: 505 });

      // Signatures
      const sigTop = 680;
      doc.strokeColor('#94a3b8').lineWidth(0.8)
        .moveTo(65, sigTop).lineTo(185, sigTop).stroke()
        .moveTo(365, sigTop).lineTo(485, sigTop).stroke();

      doc.fillColor('#334155').font('Helvetica').fontSize(8.5);
      doc.text(`Course Teacher (${data.teacherName})`, 65, sigTop + 6, { width: 120, align: 'center' });
      doc.text('Head of Department / Controller', 365, sigTop + 6, { width: 120, align: 'center' });

      // Footer
      doc.fillColor('#94a3b8').fontSize(7.5)
        .text(`Generated on ${new Date().toLocaleString()} | Edunova Academic Management System`, 45, 770, { align: 'center', width: 505 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generate Complete Class Result Sheet (Multi-page PDF)
 */
export async function generateClassResultPdf(data: ClassResultPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const buffers: Buffer[] = [];

      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const drawHeader = () => {
        // Institute Header
        // 1. Top Decorative Brand Accent Bar
        doc.rect(36, 20, 523.28, 4).fill('#1d4ed8');

        doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold')
          .text(data.instituteName, 40, 35, { align: 'center', width: 515 });
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#2563eb')
          .text(`TABULATION / RESULT SHEET: ${data.examName.toUpperCase()} (${data.examType})`, 40, 55, { align: 'center', width: 515 });

        // 3. Structured 2-Column Meta Info Box (Prevents all text collision)
        doc.rect(40, 75, 515, 38).fill('#f8fafc');
        doc.strokeColor('#cbd5e1').rect(40, 75, 515, 38).stroke();

        doc.fillColor('#334155').font('Helvetica').fontSize(8);
        doc.text(`Department: ${data.departmentName}`, 48, 81);
        doc.text(`Semester: ${data.semester}th`, 200, 81);
        doc.text(`Shift: ${data.shift}`, 300, 81);
        doc.text(`Session: ${data.session}`, 410, 81);

        doc.text(`Subject: ${data.subjectName} (${data.subjectCode})`, 48, 97);
        doc.text(`Total Marks: ${data.totalMarks}`, 200, 97);
        doc.text(`Pass Marks: ${data.passMarks ?? 'N/A'}`, 300, 97);
        doc.text(`Status: ${data.status}`, 410, 97);
      };

      // 4. Summary Metric Badges Strip
      const tableTop = 156;
      const rowHeight = 20;
      let currentY = tableTop;

      const drawTableHeader = (y: number) => {
        doc.rect(36, y, 523.28, 22).fill('#1e293b');
        doc.strokeColor('#cbd5e1').rect(40, y, 515, 20).stroke();

        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8);
        doc.text('SL', 45, y + 6);
        doc.text('Roll No', 75, y + 6);
        doc.text('Student Name', 145, y + 6);
        doc.text('Total', 300, y + 6);
        doc.text('Obtained', 345, y + 6);
        doc.text('%', 400, y + 6);
        doc.text('Grade', 435, y + 6);
        doc.text('GP', 475, y + 6);
        doc.text('Result', 510, y + 6);
      };

      drawHeader();
      drawTableHeader(currentY);
      currentY += 20;

      data.records.forEach((r, idx) => {
        // Page break if near bottom
        if (currentY > 740) {
          doc.addPage();
          drawHeader();
          currentY = tableTop;
          drawTableHeader(currentY);
          currentY += 20;
        }

        const bg = idx % 2 === 0 ? '#ffffff' : '#fcfcfc';
        doc.rect(40, currentY, 515, rowHeight).fill(bg);
        doc.strokeColor('#f1f5f9').rect(40, currentY, 515, rowHeight).stroke();

        doc.fillColor('#334155').font('Helvetica').fontSize(8);
        doc.text(r.sl.toString(), 45, currentY + 5);
        doc.text(r.rollNo || '-', 75, currentY + 5);
        doc.text(r.studentName, 145, currentY + 5, { width: 145, ellipsis: true });
        doc.text(data.totalMarks.toString(), 300, currentY + 5);

        if (r.obtainedMarks != null) {
          const isPassed = r.grade !== 'F';
          doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626')
            .text(r.obtainedMarks.toString(), 345, currentY + 5);
          doc.font('Helvetica').fillColor('#334155')
            .text(`${r.percentage}%`, 400, currentY + 5);
          doc.font('Helvetica-Bold').fillColor(isPassed ? '#0f172a' : '#dc2626')
            .text(r.grade || '-', 435, currentY + 5);
          doc.text(r.gradePoint != null ? r.gradePoint.toFixed(2) : '-', 475, currentY + 5);
          doc.text(isPassed ? 'PASS' : 'FAIL', 510, currentY + 5);
        } else {
          doc.fillColor('#94a3b8').text('Pending', 345, currentY + 5);
          doc.text('-', 400, currentY + 5);
          doc.text('-', 435, currentY + 5);
          doc.text('-', 475, currentY + 5);
          doc.text('-', 510, currentY + 5);
        }

        currentY += rowHeight;
      });

      // Footer
      doc.fillColor('#94a3b8').fontSize(7.5)
        .text(`Generated on ${new Date().toLocaleString()} by ${data.teacherName} | Edunova`, 40, 780, { align: 'center', width: 515 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
