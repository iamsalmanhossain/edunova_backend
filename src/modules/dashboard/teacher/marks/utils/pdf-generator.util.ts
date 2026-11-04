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
 * Styled for maximum clarity on desktop, tablet, and mobile viewers.
 */
export async function generateStudentResultPdf(data: StudentResultPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 36,
        size: 'A4',
        bufferPages: true,
      });
      const buffers: Buffer[] = [];

      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });
      doc.on('error', (err) => reject(err));

      const pageWidth = 523.28;
      const leftX = 36;

      // 1. Top Decorative Brand Bar
      doc.rect(leftX, 24, pageWidth, 5).fill('#1d4ed8');

      // 2. Institution & Document Header
      doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold')
        .text(data.instituteName, leftX, 38, { width: pageWidth, align: 'center' });

      doc.fontSize(11).font('Helvetica-Bold').fillColor('#1d4ed8')
        .text('STUDENT ACADEMIC REPORT CARD', leftX, 60, { width: pageWidth, align: 'center' });

      doc.fontSize(9).font('Helvetica').fillColor('#64748b')
        .text(`Assessment: ${data.examName} (${data.examType})`, leftX, 76, { width: pageWidth, align: 'center' });

      // 3. Student & Academic Info Box (Structured 2-Column Grid)
      const infoTop = 98;
      const infoHeight = 84;
      doc.roundedRect(leftX, infoTop, pageWidth, infoHeight, 4).fillAndStroke('#f8fafc', '#cbd5e1');

      const col1X = leftX + 14;
      const col2X = leftX + 275;

      // Left Column
      doc.fillColor('#1e293b').fontSize(8.5).font('Helvetica-Bold')
        .text('Student Name:', col1X, infoTop + 12);
      doc.fillColor('#0f172a').font('Helvetica-Bold')
        .text(data.studentName, col1X + 75, infoTop + 12, { width: 175, ellipsis: true });

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Roll No:', col1X, infoTop + 28);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(data.rollNo || 'N/A', col1X + 75, infoTop + 28);

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Registration:', col1X, infoTop + 44);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(data.registrationNo || 'N/A', col1X + 75, infoTop + 44);

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Department:', col1X, infoTop + 60);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(data.departmentName, col1X + 75, infoTop + 60, { width: 175, ellipsis: true });

      // Right Column
      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Semester:', col2X, infoTop + 12);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(`${data.semester}th Semester`, col2X + 60, infoTop + 12);

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Shift:', col2X, infoTop + 28);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(data.shift, col2X + 60, infoTop + 28);

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Session:', col2X, infoTop + 44);
      doc.fillColor('#0f172a').font('Helvetica')
        .text(data.session, col2X + 60, infoTop + 44);

      doc.fillColor('#475569').font('Helvetica-Bold')
        .text('Status:', col2X, infoTop + 60);
      const isPublished = data.status === 'PUBLISHED';
      doc.fillColor(isPublished ? '#16a34a' : '#d97706').font('Helvetica-Bold')
        .text(data.status, col2X + 60, infoTop + 60);

      // 4. Performance Table
      const tableTop = 200;
      doc.rect(leftX, tableTop, pageWidth, 24).fill('#1e293b');

      doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold');
      doc.text('Subject Title & Code', leftX + 12, tableTop + 7, { width: 200 });
      doc.text('Total', leftX + 225, tableTop + 7, { width: 45, align: 'center' });
      doc.text('Obtained', leftX + 280, tableTop + 7, { width: 50, align: 'center' });
      doc.text('Percentage', leftX + 340, tableTop + 7, { width: 55, align: 'center' });
      doc.text('Grade', leftX + 405, tableTop + 7, { width: 45, align: 'center' });
      doc.text('Grade Point', leftX + 460, tableTop + 7, { width: 55, align: 'center' });

      // Table Row
      const rowY = tableTop + 24;
      doc.rect(leftX, rowY, pageWidth, 32).fillAndStroke('#ffffff', '#cbd5e1');

      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text(`${data.subjectName} (${data.subjectCode})`, leftX + 12, rowY + 11, { width: 205, ellipsis: true });

      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      doc.text(data.totalMarks.toString(), leftX + 225, rowY + 11, { width: 45, align: 'center' });

      const isPassed = data.grade !== 'F';
      doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
      doc.text(data.obtainedMarks.toString(), leftX + 280, rowY + 11, { width: 50, align: 'center' });

      doc.font('Helvetica').fillColor('#334155');
      doc.text(`${data.percentage}%`, leftX + 340, rowY + 11, { width: 55, align: 'center' });

      doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
      doc.text(data.grade, leftX + 405, rowY + 11, { width: 45, align: 'center' });

      doc.font('Helvetica-Bold').fillColor('#0f172a');
      doc.text(data.gradePoint.toFixed(2), leftX + 460, rowY + 11, { width: 55, align: 'center' });

      // 5. Result Summary Card
      const summaryTop = 270;
      doc.roundedRect(leftX, summaryTop, pageWidth, 54, 4).fillAndStroke('#f8fafc', '#cbd5e1');

      doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(9.5)
        .text('Evaluation Summary:', leftX + 14, summaryTop + 10);

      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      doc.text(`GPA: ${data.gradePoint.toFixed(2)}`, leftX + 14, summaryTop + 28);
      doc.text(`Letter Grade: ${data.grade}`, leftX + 170, summaryTop + 28);

      doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
      doc.text(`Final Status: ${isPassed ? 'PASSED' : 'FAILED'}`, leftX + 340, summaryTop + 28);

      if (data.remarks) {
        doc.fillColor('#64748b').font('Helvetica-Oblique').fontSize(8)
          .text(`Teacher Remarks: "${data.remarks}"`, leftX + 14, summaryTop + 65);
      }

      // 6. Grading Standard Reference
      const scaleTop = 350;
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(8.5)
        .text('BTEB Grading Scale Reference:', leftX, scaleTop);

      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(
          '80-100%: A+ (4.00) | 75-79%: A (3.75) | 70-74%: A- (3.50) | 65-69%: B+ (3.25) | 60-64%: B (3.00) | 55-59%: B- (2.75) | 50-54%: C+ (2.50) | 45-49%: C (2.25) | 40-44%: D (2.00) | <40%: F (0.00)',
          leftX,
          scaleTop + 14,
          { width: pageWidth },
        );

      // 7. Signatures
      const sigTop = 680;
      doc.strokeColor('#94a3b8').lineWidth(0.8)
        .moveTo(leftX + 20, sigTop).lineTo(leftX + 170, sigTop).stroke()
        .moveTo(leftX + 350, sigTop).lineTo(leftX + 500, sigTop).stroke();

      doc.fillColor('#334155').font('Helvetica').fontSize(8.5);
      doc.text(`Course Teacher (${data.teacherName})`, leftX + 20, sigTop + 6, { width: 150, align: 'center' });
      doc.text('Head of Department / Controller', leftX + 350, sigTop + 6, { width: 150, align: 'center' });

      // Page numbering across all pages before document finalization
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(7.5).fillColor('#94a3b8').font('Helvetica')
          .text(
            `Page ${i + 1} of ${range.count} | Official Academic Record | Edunova IMS`,
            36,
            778,
            { align: 'center', width: 523, lineBreak: false },
          );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generate Complete Class Result Sheet (Multi-page PDF)
 * Fixed spacing grid that eliminates text overlap, optimized for mobile & desktop PDF viewers.
 */
export async function generateClassResultPdf(data: ClassResultPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 36,
        size: 'A4',
        bufferPages: true,
      });
      const buffers: Buffer[] = [];

      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });
      doc.on('error', (err) => reject(err));

      const pageWidth = 523.28;
      const leftX = 36;

      // Calculate class performance statistics
      const totalStudents = data.records.length;
      const evaluated = data.records.filter((r) => r.obtainedMarks != null);
      const passedCount = evaluated.filter((r) => r.grade !== 'F').length;
      const failedCount = evaluated.length - passedCount;
      const passRate = evaluated.length > 0 ? Math.round((passedCount / evaluated.length) * 100) : 0;
      const totalScore = evaluated.reduce((sum, r) => sum + (r.obtainedMarks || 0), 0);
      const classAvg = evaluated.length > 0 ? (totalScore / evaluated.length).toFixed(1) : 'N/A';

      const drawHeader = () => {
        // 1. Top Decorative Brand Accent Bar
        doc.rect(leftX, 20, pageWidth, 4).fill('#1d4ed8');

        // 2. Institute Branding
        doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold')
          .text(data.instituteName, leftX, 30, { align: 'center', width: pageWidth });

        doc.fontSize(11).font('Helvetica-Bold').fillColor('#1d4ed8')
          .text(`TABULATION / RESULT SHEET: ${data.examName.toUpperCase()} (${data.examType})`, leftX, 50, { align: 'center', width: pageWidth });

        // 3. Structured 2-Column Meta Info Box (Prevents all text collision)
        const boxTop = 68;
        const boxHeight = 54;
        doc.roundedRect(leftX, boxTop, pageWidth, boxHeight, 3).fillAndStroke('#f8fafc', '#cbd5e1');

        const col1X = leftX + 10;
        const col2X = leftX + 310;

        // Left Column (Department & Subject details with generous width)
        doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8)
          .text('Department:', col1X, boxTop + 7);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.departmentName, col1X + 60, boxTop + 7, { width: 230, ellipsis: true });

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Subject:', col1X, boxTop + 22);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(`${data.subjectName} (${data.subjectCode})`, col1X + 60, boxTop + 22, { width: 230, ellipsis: true });

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Teacher:', col1X, boxTop + 37);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.teacherName, col1X + 60, boxTop + 37, { width: 230, ellipsis: true });

        // Right Column (Semester, Shift, Session, Marks, Status)
        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Semester:', col2X, boxTop + 7);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(`${data.semester}th`, col2X + 48, boxTop + 7);

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Shift:', col2X + 85, boxTop + 7);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.shift, col2X + 115, boxTop + 7);

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Session:', col2X, boxTop + 22);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.session, col2X + 48, boxTop + 22);

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Status:', col2X + 105, boxTop + 22);
        const isPub = data.status === 'PUBLISHED';
        doc.fillColor(isPub ? '#16a34a' : '#d97706').font('Helvetica-Bold')
          .text(data.status, col2X + 140, boxTop + 22);

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Total Marks:', col2X, boxTop + 37);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.totalMarks.toString(), col2X + 55, boxTop + 37);

        doc.fillColor('#1e293b').font('Helvetica-Bold')
          .text('Pass Marks:', col2X + 90, boxTop + 37);
        doc.fillColor('#0f172a').font('Helvetica')
          .text(data.passMarks ? data.passMarks.toString() : 'N/A', col2X + 145, boxTop + 37);

        // 4. Summary Metric Badges Strip
        const statsTop = boxTop + boxHeight + 6;
        const statsHeight = 20;
        doc.rect(leftX, statsTop, pageWidth, statsHeight).fill('#f1f5f9');
        doc.strokeColor('#e2e8f0').rect(leftX, statsTop, pageWidth, statsHeight).stroke();

        doc.fillColor('#334155').font('Helvetica').fontSize(8);
        doc.text(
          `Total Students: ${totalStudents}   |   Evaluated: ${evaluated.length}   |   Passed: ${passedCount}   |   Failed: ${failedCount}   |   Pass Rate: ${passRate}%   |   Class Average: ${classAvg}/${data.totalMarks}`,
          leftX,
          statsTop + 6,
          { align: 'center', width: pageWidth },
        );
      };

      const tableTop = 156;
      const rowHeight = 21;
      let currentY = tableTop;

      const drawTableHeader = (y: number) => {
        doc.rect(leftX, y, pageWidth, 22).fill('#1e293b');
        doc.strokeColor('#0f172a').rect(leftX, y, pageWidth, 22).stroke();

        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
        doc.text('SL', leftX + 4, y + 7, { width: 24, align: 'center' });
        doc.text('Roll No', leftX + 32, y + 7, { width: 62, align: 'center' });
        doc.text('Student Name', leftX + 100, y + 7, { width: 165, align: 'left' });
        doc.text('Total', leftX + 270, y + 7, { width: 40, align: 'center' });
        doc.text('Obtained', leftX + 314, y + 7, { width: 48, align: 'center' });
        doc.text('%', leftX + 366, y + 7, { width: 40, align: 'center' });
        doc.text('Grade', leftX + 410, y + 7, { width: 38, align: 'center' });
        doc.text('GP', leftX + 452, y + 7, { width: 32, align: 'center' });
        doc.text('Result', leftX + 488, y + 7, { width: 32, align: 'center' });
      };

      drawHeader();
      drawTableHeader(currentY);
      currentY += 22;

      if (data.records.length === 0) {
        doc.rect(leftX, currentY, pageWidth, 28).fill('#f8fafc');
        doc.strokeColor('#e2e8f0').lineWidth(0.5).rect(leftX, currentY, pageWidth, 28).stroke();
        doc.fillColor('#64748b').font('Helvetica-Oblique').fontSize(9)
          .text('No student marks records entered for this examination yet.', leftX, currentY + 9, {
            width: pageWidth,
            align: 'center',
          });
        currentY += 28;
      }

      data.records.forEach((r, idx) => {
        // Page break if row reaches footer area (keep ample clearance for page footer at 778)
        if (currentY > 740) {
          doc.addPage();
          drawHeader();
          currentY = tableTop;
          drawTableHeader(currentY);
          currentY += 22;
        }

        const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        doc.rect(leftX, currentY, pageWidth, rowHeight).fill(bg);
        doc.strokeColor('#e2e8f0').lineWidth(0.5).rect(leftX, currentY, pageWidth, rowHeight).stroke();

        // SL
        doc.fillColor('#64748b').font('Helvetica').fontSize(8);
        doc.text(r.sl.toString(), leftX + 4, currentY + 6, { width: 24, align: 'center' });

        // Roll
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8);
        doc.text(r.rollNo || '-', leftX + 32, currentY + 6, { width: 62, align: 'center' });

        // Name (guaranteed text bounds, no overflow)
        doc.fillColor('#1e293b').font('Helvetica').fontSize(8);
        doc.text(r.studentName, leftX + 100, currentY + 6, { width: 165, ellipsis: true });

        // Total
        doc.fillColor('#64748b');
        doc.text(data.totalMarks.toString(), leftX + 270, currentY + 6, { width: 40, align: 'center' });

        if (r.obtainedMarks != null) {
          const isPassed = r.grade !== 'F';

          // Obtained Marks
          doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
          doc.text(r.obtainedMarks.toString(), leftX + 314, currentY + 6, { width: 48, align: 'center' });

          // Percentage
          doc.font('Helvetica').fillColor('#334155');
          doc.text(`${r.percentage}%`, leftX + 366, currentY + 6, { width: 40, align: 'center' });

          // Grade
          doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
          doc.text(r.grade || '-', leftX + 410, currentY + 6, { width: 38, align: 'center' });

          // Grade Point
          doc.font('Helvetica').fillColor('#0f172a');
          doc.text(r.gradePoint != null ? r.gradePoint.toFixed(2) : '-', leftX + 452, currentY + 6, { width: 32, align: 'center' });

          // Result Status
          doc.font('Helvetica-Bold').fillColor(isPassed ? '#16a34a' : '#dc2626');
          doc.text(isPassed ? 'PASS' : 'FAIL', leftX + 488, currentY + 6, { width: 32, align: 'center' });
        } else {
          doc.fillColor('#94a3b8').font('Helvetica-Oblique');
          doc.text('Pending', leftX + 314, currentY + 6, { width: 48, align: 'center' });
          doc.text('-', leftX + 366, currentY + 6, { width: 40, align: 'center' });
          doc.text('-', leftX + 410, currentY + 6, { width: 38, align: 'center' });
          doc.text('-', leftX + 452, currentY + 6, { width: 32, align: 'center' });
          doc.text('-', leftX + 488, currentY + 6, { width: 32, align: 'center' });
        }

        currentY += rowHeight;
      });

      // Automatic Page Numbering across all pages before document finalization
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(7.5).fillColor('#94a3b8').font('Helvetica')
          .text(
            `Page ${i + 1} of ${range.count} | ${data.subjectName} (${data.subjectCode}) | Edunova Academic Management System`,
            36,
            778,
            { align: 'center', width: 523, lineBreak: false },
          );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
