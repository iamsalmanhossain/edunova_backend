import PDFDocument from 'pdfkit';

export interface MasterExamSummary {
  examId: string;
  examName: string;
  examType: string;
  totalMarks: number;
}

export interface MasterStudentOverview {
  sl: number;
  studentId: string;
  rollNo: string;
  studentName: string;
  totalClassesHeld: number;
  totalPresent: number;
  totalAbsent: number;
  attendancePercentage: number;
  examMarks: Record<string, { obtainedMarks: number | null; percentage: number | null; grade: string | null }>;
  totalMarksObtained: number;
  totalMaxMarks: number;
  overallPercentage: number;
  overallGrade: string;
  overallGradePoint: number;
  remarks: string;
}

export interface SubjectMasterOverviewData {
  instituteName: string;
  departmentName: string;
  semester: number;
  shift: string;
  session?: string;
  subjectName: string;
  subjectCode: string;
  teacherName: string;
  totalClassesHeld: number;
  classAvgAttendance: number;
  classAvgMarksPct: number;
  exams: MasterExamSummary[];
  students: MasterStudentOverview[];
}

/**
 * Generate Master Semester & Subject Academic Overview PDF (Landscape)
 * Tabular matrix containing Total Classes, Total Present/Absent, and All Exam marks.
 */
export function generateMasterOverviewPdf(data: SubjectMasterOverviewData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 36,
      bufferPages: true,
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const pageWidth = 841.89;
    const pageHeight = 595.28;
    const margin = 36;
    const contentWidth = pageWidth - margin * 2; // 769.89

    const renderHeader = () => {
      doc.save();
      doc.rect(margin, margin, contentWidth, 72).fill('#0F172A');

      doc.fillColor('#FFFFFF').fontSize(15).font('Helvetica-Bold')
        .text(data.instituteName, margin, margin + 10, { align: 'center', width: contentWidth });

      doc.fontSize(9.5).font('Helvetica').fillColor('#E2E8F0')
        .text(
          `Department: ${data.departmentName}  |  Semester: ${data.semester}  |  Shift: ${data.shift}  |  Instructor: ${data.teacherName}`,
          margin,
          margin + 30,
          { align: 'center', width: contentWidth },
        );

      doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#38BDF8')
        .text(
          `SUBJECT MASTER ACADEMIC OVERVIEW: ${data.subjectName} (${data.subjectCode})`,
          margin,
          margin + 48,
          { align: 'center', width: contentWidth },
        );

      doc.restore();
    };

    // Render Stats Strip
    const renderStatsStrip = (y: number) => {
      doc.save();
      doc.rect(margin, y, contentWidth, 24).fill('#F1F5F9');
      doc.strokeColor('#CBD5E1').lineWidth(0.5).rect(margin, y, contentWidth, 24).stroke();

      doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold');
      const statW = contentWidth / 5;

      doc.text(`Total Students: ${data.students.length}`, margin + 8, y + 8, { width: statW - 10 });
      doc.text(`Total Classes Held: ${data.totalClassesHeld}`, margin + statW, y + 8, { width: statW - 10 });
      doc.text(`Total Exams Conducted: ${data.exams.length}`, margin + statW * 2, y + 8, { width: statW - 10 });
      doc.text(`Avg Attendance: ${data.classAvgAttendance.toFixed(1)}%`, margin + statW * 3, y + 8, { width: statW - 10 });
      doc.text(`Avg Academic Score: ${data.classAvgMarksPct.toFixed(1)}%`, margin + statW * 4, y + 8, { width: statW - 10 });

      doc.restore();
      return y + 28;
    };

    renderHeader();
    let currentY = renderStatsStrip(margin + 76);

    // Dynamic Column widths based on number of exams
    const maxExamsDisplay = Math.min(6, data.exams.length);
    const examColWidth = maxExamsDisplay > 0 ? Math.floor(220 / maxExamsDisplay) : 50;

    const renderTableHeaders = (y: number) => {
      doc.save();
      doc.rect(margin, y, contentWidth, 22).fill('#1E293B');
      doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');

      doc.text('SL', margin + 4, y + 6, { width: 20, align: 'left' });
      doc.text('Roll No', margin + 26, y + 6, { width: 55, align: 'left' });
      doc.text('Student Name', margin + 84, y + 6, { width: 125, align: 'left' });

      // Attendance Columns
      doc.text('Held', margin + 212, y + 6, { width: 30, align: 'center' });
      doc.text('Pres', margin + 244, y + 6, { width: 30, align: 'center' });
      doc.text('Attd%', margin + 276, y + 6, { width: 38, align: 'center' });

      // Exam Columns
      let examX = margin + 318;
      for (let i = 0; i < maxExamsDisplay; i++) {
        const ex = data.exams[i];
        doc.text(`${ex.examName.slice(0, 10)} (${ex.totalMarks})`, examX, y + 6, { width: examColWidth, align: 'center', ellipsis: true });
        examX += examColWidth;
      }

      // Summary Right Edge
      const rightEdge = margin + contentWidth;
      doc.text('Tot Marks', rightEdge - 150, y + 6, { width: 50, align: 'center' });
      doc.text('Overall%', rightEdge - 98, y + 6, { width: 45, align: 'center' });
      doc.text('Grade', rightEdge - 50, y + 6, { width: 45, align: 'center' });

      doc.restore();
      return y + 24;
    };

    currentY = renderTableHeaders(currentY);

    data.students.forEach((st, idx) => {
      // Pagination Check
      if (currentY > pageHeight - 45) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
        renderHeader();
        currentY = renderStatsStrip(margin + 76);
        currentY = renderTableHeaders(currentY);
      }

      const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      doc.rect(margin, currentY, contentWidth, 18).fill(rowBg);

      doc.fillColor('#0F172A').fontSize(7.8).font('Helvetica');
      doc.text(String(st.sl), margin + 4, currentY + 5, { width: 20 });
      doc.font('Helvetica-Bold').text(st.rollNo, margin + 26, currentY + 5, { width: 55 });
      doc.font('Helvetica').text(st.studentName, margin + 84, currentY + 5, { width: 125, ellipsis: true });

      // Attendance
      doc.text(String(st.totalClassesHeld), margin + 212, currentY + 5, { width: 30, align: 'center' });
      doc.fillColor('#16A34A').text(String(st.totalPresent), margin + 244, currentY + 5, { width: 30, align: 'center' });

      const attdColor = st.attendancePercentage >= 75 ? '#16A34A' : st.attendancePercentage >= 60 ? '#D97706' : '#DC2626';
      doc.fillColor(attdColor).font('Helvetica-Bold').text(`${st.attendancePercentage.toFixed(0)}%`, margin + 276, currentY + 5, { width: 38, align: 'center' });

      // Exams
      let examX = margin + 318;
      for (let i = 0; i < maxExamsDisplay; i++) {
        const ex = data.exams[i];
        const res = st.examMarks[ex.examId];
        doc.font('Helvetica');
        if (res && res.obtainedMarks !== null) {
          const markColor = res.grade === 'F' ? '#DC2626' : '#0F172A';
          doc.fillColor(markColor).text(String(res.obtainedMarks), examX, currentY + 5, { width: examColWidth, align: 'center' });
        } else {
          doc.fillColor('#94A3B8').text('-', examX, currentY + 5, { width: examColWidth, align: 'center' });
        }
        examX += examColWidth;
      }

      // Summary
      const rightEdge = margin + contentWidth;
      doc.fillColor('#0F172A').font('Helvetica');
      const marksText = data.exams.length > 0 ? `${st.totalMarksObtained}/${st.totalMaxMarks}` : '-';
      doc.text(marksText, rightEdge - 150, currentY + 5, { width: 50, align: 'center' });

      const scoreColor = st.overallPercentage >= 60 ? '#16A34A' : st.overallPercentage >= 40 ? '#D97706' : '#DC2626';
      doc.fillColor(scoreColor).font('Helvetica-Bold');
      doc.text(data.exams.length > 0 ? `${st.overallPercentage.toFixed(0)}%` : '-', rightEdge - 98, currentY + 5, { width: 45, align: 'center' });

      const gradeColor = st.overallGrade === 'F' ? '#DC2626' : '#16A34A';
      doc.fillColor(gradeColor).text(data.exams.length > 0 ? st.overallGrade : '-', rightEdge - 50, currentY + 5, { width: 45, align: 'center' });

      currentY += 18;
    });

    // Page numbers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#64748B').font('Helvetica').text(
        `Page ${i + 1} of ${range.count}  |  ${data.subjectName} (${data.subjectCode}) Master Overview  |  Edunova Academic Management System`,
        margin,
        pageHeight - 22,
        { align: 'center', width: contentWidth },
      );
    }

    doc.end();
  });
}

