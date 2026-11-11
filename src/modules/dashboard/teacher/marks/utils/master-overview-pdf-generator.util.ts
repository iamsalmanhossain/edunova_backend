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
  // Theory Attendance
  theoryClassesHeld: number;
  theoryPresent: number;
  theoryAbsent: number;
  theoryAttdPct: number;
  // Practical Attendance
  practicalClassesHeld: number;
  practicalPresent: number;
  practicalAbsent: number;
  practicalAttdPct: number;
  // Total Attendance
  totalClassesHeld: number;
  totalPresent: number;
  totalAbsent: number;
  attendancePercentage: number;
  // Exams
  examMarks: Record<
    string,
    { obtainedMarks: number | null; percentage: number | null; grade: string | null }
  >;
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
  theoryClassesHeld: number;
  practicalClassesHeld: number;
  totalClassesHeld: number;
  classAvgAttendance: number;
  classAvgMarksPct: number;
  exams: MasterExamSummary[];
  students: MasterStudentOverview[];
}

function formatSemester(sem: number): string {
  if (sem === 1) return '1st Semester';
  if (sem === 2) return '2nd Semester';
  if (sem === 3) return '3rd Semester';
  return `${sem}th Semester`;
}

function formatShift(shift: string): string {
  if (shift === 'FIRST_SHIFT') return '1st Shift (Morning)';
  if (shift === 'SECOND_SHIFT') return '2nd Shift (Day)';
  return shift || 'Regular Shift';
}

/**
 * Generate Master Semester & Subject Academic Overview PDF (Landscape)
 * Tabular matrix separating Theory & Practical Attendance and All Exam Marks.
 */
export function generateMasterOverviewPdf(data: SubjectMasterOverviewData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 28, bottom: 0, left: 36, right: 36 },
      bufferPages: true,
      info: {
        Title: `${data.subjectName} (${data.subjectCode}) - Master Academic & Attendance Report`,
        Author: data.teacherName || 'Edunova Academic System',
        Subject: `Semester ${data.semester} Comprehensive Evaluation`,
      },
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const pageWidth = 841.89;
    const pageHeight = 595.28;
    const margin = 36;
    const topMargin = 28;
    const contentWidth = pageWidth - margin * 2; // 769.89

    const semesterLabel = formatSemester(data.semester);
    const shiftLabel = formatShift(data.shift);

    // 1. Top Banner & Academic Metadata
    const renderHeader = () => {
      doc.save();

      // Outer Header Box with Dark Green Brand Fill
      doc.rect(margin, topMargin, contentWidth, 64).fill('#0a4b32');

      // Top Gold Accent Line
      doc.rect(margin, topMargin, contentWidth, 3).fill('#c48b28');

      // Institute Name (Title)
      doc
        .fillColor('#FFFFFF')
        .fontSize(13.5)
        .font('Helvetica-Bold')
        .text((data.instituteName || 'Edunova Polytechnic Institute').toUpperCase(), margin + 10, topMargin + 7, {
          align: 'center',
          width: contentWidth - 20,
          lineBreak: false,
        });

      // Department & Academic Meta Subtitle
      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#E2ECE6')
        .text(
          `Department: ${data.departmentName}   •   Semester: ${semesterLabel}   •   Shift: ${shiftLabel}   •   Instructor: ${data.teacherName}`,
          margin + 10,
          topMargin + 25,
          { align: 'center', width: contentWidth - 20, lineBreak: false },
        );

      // Subject Name
      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor('#F5D59A')
        .text(
          `CONSOLIDATED MASTER ACADEMIC & ATTENDANCE REPORT: ${data.subjectName.toUpperCase()} (${data.subjectCode})`,
          margin + 10,
          topMargin + 39,
          { align: 'center', width: contentWidth - 20, lineBreak: false },
        );

      // Classes breakdown
      doc
        .fontSize(8)
        .font('Helvetica-Bold')
        .fillColor('#FFFFFF')
        .text(
          `CLASSES HELD: ${data.totalClassesHeld} (THEORY: ${data.theoryClassesHeld} | PRACTICAL: ${data.practicalClassesHeld})`,
          margin + 10,
          topMargin + 52,
          { align: 'center', width: contentWidth - 20, lineBreak: false },
        );

      doc.restore();
    };

    // 2. Summary Statistics Strip
    const renderStatsStrip = (y: number) => {
      doc.save();
      doc.rect(margin, y, contentWidth, 20).fill('#F0F7F3');
      doc.strokeColor('#D8E5DD').lineWidth(0.5).rect(margin, y, contentWidth, 20).stroke();

      doc.fillColor('#0a4b32').fontSize(7.5).font('Helvetica-Bold');
      const statW = contentWidth / 6;

      doc.text(`Enrolled Students: ${data.students.length}`, margin + 6, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });
      doc.text(`Theory Held: ${data.theoryClassesHeld}`, margin + statW, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });
      doc.text(`Practical Held: ${data.practicalClassesHeld}`, margin + statW * 2, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });
      doc.text(`Exams Conducted: ${data.exams.length}`, margin + statW * 3, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });
      doc.text(`Avg Attendance: ${data.classAvgAttendance.toFixed(1)}%`, margin + statW * 4, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });
      doc.text(`Avg Academic Score: ${data.classAvgMarksPct.toFixed(1)}%`, margin + statW * 5, y + 6, {
        width: statW - 8,
        lineBreak: false,
      });

      doc.restore();
      return y + 24;
    };

    renderHeader();
    let currentY = renderStatsStrip(topMargin + 68);

    // 3. Dynamic Columns Layout
    const displayedExams = data.exams.slice(0, 8);
    const examColWidth =
      displayedExams.length > 0 ? Math.floor(336 / displayedExams.length) : 336;

    const renderTableHeaders = (y: number) => {
      doc.save();
      // Main Table Header Bar
      doc.rect(margin, y, contentWidth, 24).fill('#073825');
      doc.fillColor('#FFFFFF').fontSize(7).font('Helvetica-Bold');

      // Student Info
      doc.text('SL', margin + 4, y + 7, { width: 16, align: 'left', lineBreak: false });
      doc.text('Roll / ID', margin + 22, y + 7, { width: 48, align: 'left', lineBreak: false });
      doc.text('Student Name', margin + 72, y + 7, { width: 102, align: 'left', lineBreak: false });

      // Theory Attendance Columns
      doc.fillColor('#F5D59A').text('— THEORY —', margin + 175, y + 2, { width: 68, align: 'center', lineBreak: false });
      doc.fillColor('#A7F3D0').text('P', margin + 175, y + 12, { width: 20, align: 'center', lineBreak: false });
      doc.fillColor('#FECDD3').text('A', margin + 197, y + 12, { width: 20, align: 'center', lineBreak: false });
      doc.fillColor('#FDE68A').text('T%', margin + 219, y + 12, { width: 24, align: 'center', lineBreak: false });

      // Practical Attendance Columns
      doc.fillColor('#F5D59A').text('— PRACTICAL —', margin + 247, y + 2, { width: 68, align: 'center', lineBreak: false });
      doc.fillColor('#A7F3D0').text('P', margin + 247, y + 12, { width: 20, align: 'center', lineBreak: false });
      doc.fillColor('#FECDD3').text('A', margin + 269, y + 12, { width: 20, align: 'center', lineBreak: false });
      doc.fillColor('#FDE68A').text('P%', margin + 291, y + 12, { width: 24, align: 'center', lineBreak: false });

      // Dynamic Exam & Assessment Columns (CT-1, CT-2, Viva, Midterm...)
      doc.fillColor('#FFFFFF');
      if (displayedExams.length === 0) {
        doc.text('Examination & Assessment Marks (No Exams Recorded Yet)', margin + 318, y + 7, {
          width: 336,
          align: 'center',
          lineBreak: false,
        });
      } else {
        let examX = margin + 318;
        for (let i = 0; i < displayedExams.length; i++) {
          const ex = displayedExams[i];
          const shortName = ex.examName.length > 12 ? `${ex.examName.slice(0, 11)}..` : ex.examName;
          doc.text(`${shortName} (${ex.totalMarks})`, examX, y + 7, {
            width: examColWidth,
            align: 'center',
            ellipsis: true,
            lineBreak: false,
          });
          examX += examColWidth;
        }
      }

      // Performance Summary Columns
      const rightEdge = margin + contentWidth;
      doc.fillColor('#FDE68A').text('Total', rightEdge - 116, y + 7, { width: 46, align: 'center', lineBreak: false });
      doc.fillColor('#FFFFFF').text('Score%', rightEdge - 70, y + 7, { width: 38, align: 'center', lineBreak: false });
      doc.fillColor('#A7F3D0').text('Grade', rightEdge - 32, y + 7, { width: 30, align: 'center', lineBreak: false });

      doc.restore();
      return y + 26;
    };

    currentY = renderTableHeaders(currentY);

    // 4. Student Rows
    data.students.forEach((st, idx) => {
      // Pagination Check (Landscape height is 595.28 pt)
      if (currentY + 17 > pageHeight - 32) {
        doc.addPage({
          size: 'A4',
          layout: 'landscape',
          margins: { top: 28, bottom: 0, left: 36, right: 36 },
        });
        renderHeader();
        currentY = renderStatsStrip(topMargin + 68);
        currentY = renderTableHeaders(currentY);
      }

      const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F9FCFA';
      doc.rect(margin, currentY, contentWidth, 17).fill(rowBg);

      // Row divider line
      doc.strokeColor('#EEF2EF').lineWidth(0.5)
        .moveTo(margin, currentY + 17)
        .lineTo(margin + contentWidth, currentY + 17)
        .stroke();

      // Student Info (NO '#' in Roll No)
      doc.fillColor('#475569').fontSize(7.5).font('Helvetica');
      doc.text(String(st.sl), margin + 4, currentY + 4, { width: 16, align: 'left', lineBreak: false });

      doc.font('Helvetica-Bold').fillColor('#0a4b32');
      const cleanRoll = String(st.rollNo || '').replace(/^#+/, '');
      doc.text(cleanRoll, margin + 22, currentY + 4, { width: 48, align: 'left', lineBreak: false });

      doc.font('Helvetica').fillColor('#0f172a');
      doc.text(st.studentName, margin + 72, currentY + 4, { width: 102, ellipsis: true, lineBreak: false });

      // Theory Attendance Data (Present, Absent, %)
      doc.font('Helvetica-Bold').fillColor(st.theoryPresent > 0 ? '#15803d' : '#94a3b8');
      doc.text(String(st.theoryPresent), margin + 175, currentY + 4, { width: 20, align: 'center', lineBreak: false });

      doc.fillColor(st.theoryAbsent > 0 ? '#e11d48' : '#94a3b8');
      doc.text(String(st.theoryAbsent), margin + 197, currentY + 4, { width: 20, align: 'center', lineBreak: false });

      const theoryColor =
        st.theoryAttdPct >= 75 ? '#15803d' : st.theoryAttdPct >= 60 ? '#d97706' : '#e11d48';
      doc.fillColor(theoryColor);
      doc.text(`${st.theoryAttdPct.toFixed(0)}%`, margin + 219, currentY + 4, {
        width: 24,
        align: 'center',
        lineBreak: false,
      });

      // Practical Attendance Data (Present, Absent, %)
      doc.fillColor(st.practicalPresent > 0 ? '#15803d' : '#94a3b8');
      doc.text(String(st.practicalPresent), margin + 247, currentY + 4, { width: 20, align: 'center', lineBreak: false });

      doc.fillColor(st.practicalAbsent > 0 ? '#e11d48' : '#94a3b8');
      doc.text(String(st.practicalAbsent), margin + 269, currentY + 4, { width: 20, align: 'center', lineBreak: false });

      const practicalColor =
        st.practicalAttdPct >= 75 ? '#15803d' : st.practicalAttdPct >= 60 ? '#d97706' : '#e11d48';
      doc.fillColor(practicalColor);
      doc.text(`${st.practicalAttdPct.toFixed(0)}%`, margin + 291, currentY + 4, {
        width: 24,
        align: 'center',
        lineBreak: false,
      });

      // Dynamic Exam & Assessment Marks
      if (displayedExams.length > 0) {
        let examX = margin + 318;
        for (let i = 0; i < displayedExams.length; i++) {
          const ex = displayedExams[i];
          const res = st.examMarks[ex.examId];
          doc.font('Helvetica');
          if (res && res.obtainedMarks !== null) {
            const markColor = res.grade === 'F' ? '#e11d48' : '#0f172a';
            doc.fillColor(markColor);
            doc.text(String(res.obtainedMarks), examX, currentY + 4, {
              width: examColWidth,
              align: 'center',
              lineBreak: false,
            });
          } else {
            doc.fillColor('#cbd5e1').text('-', examX, currentY + 4, {
              width: examColWidth,
              align: 'center',
              lineBreak: false,
            });
          }
          examX += examColWidth;
        }
      } else {
        doc.font('Helvetica').fillColor('#94a3b8');
        doc.text('—', margin + 318, currentY + 4, { width: 336, align: 'center', lineBreak: false });
      }

      // Performance Summary
      const rightEdge = margin + contentWidth;
      doc.fillColor('#0f172a').font('Helvetica');
      const marksText =
        data.exams.length > 0 ? `${st.totalMarksObtained}/${st.totalMaxMarks}` : '—';
      doc.text(marksText, rightEdge - 116, currentY + 4, { width: 46, align: 'center', lineBreak: false });

      const scoreColor =
        st.overallPercentage >= 60 ? '#15803d' : st.overallPercentage >= 40 ? '#d97706' : '#e11d48';
      doc.fillColor(scoreColor).font('Helvetica-Bold');
      doc.text(data.exams.length > 0 ? `${st.overallPercentage.toFixed(0)}%` : '—', rightEdge - 70, currentY + 4, {
        width: 38,
        align: 'center',
        lineBreak: false,
      });

      const gradeColor = st.overallGrade === 'F' ? '#e11d48' : '#15803d';
      doc.fillColor(gradeColor);
      doc.text(data.exams.length > 0 ? st.overallGrade : '—', rightEdge - 32, currentY + 4, {
        width: 30,
        align: 'center',
        lineBreak: false,
      });

      currentY += 17;
    });

    // 5. Official Endorsement Signature Block on the Final Page
    const sigBlockHeight = 44;
    if (currentY + sigBlockHeight > pageHeight - 25) {
      doc.addPage({
        size: 'A4',
        layout: 'landscape',
        margins: { top: 28, bottom: 0, left: 36, right: 36 },
      });
      doc.save();
      doc.rect(margin, topMargin, contentWidth, 32).fill('#0a4b32');
      doc.rect(margin, topMargin, contentWidth, 2.5).fill('#c48b28');
      doc.fillColor('#FFFFFF').fontSize(10).font('Helvetica-Bold')
        .text(
          `${(data.instituteName || 'Edunova Polytechnic Institute').toUpperCase()} — OFFICIAL ENDORSEMENT`,
          margin + 10,
          topMargin + 10,
          { align: 'center', width: contentWidth - 20, lineBreak: false }
        );
      doc.restore();
      currentY = topMargin + 48;
    } else {
      currentY += 8;
    }

    doc.save();
    const sigColWidth = contentWidth / 3;
    const sigLineY = currentY + 18;

    // Signature 1: Course Instructor
    doc.strokeColor('#94A3B8').lineWidth(0.8)
      .moveTo(margin + 20, sigLineY)
      .lineTo(margin + sigColWidth - 20, sigLineY)
      .stroke();
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#0F172A')
      .text('Prepared By (Course Instructor)', margin + 20, sigLineY + 4, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748B')
      .text(data.teacherName, margin + 20, sigLineY + 14, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });

    // Signature 2: Head of Department
    doc.strokeColor('#94A3B8').lineWidth(0.8)
      .moveTo(margin + sigColWidth + 20, sigLineY)
      .lineTo(margin + sigColWidth * 2 - 20, sigLineY)
      .stroke();
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#0F172A')
      .text('Verified By (Head of Department)', margin + sigColWidth + 20, sigLineY + 4, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748B')
      .text(data.departmentName, margin + sigColWidth + 20, sigLineY + 14, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });

    // Signature 3: Academic In-Charge / Principal
    doc.strokeColor('#94A3B8').lineWidth(0.8)
      .moveTo(margin + sigColWidth * 2 + 20, sigLineY)
      .lineTo(margin + contentWidth - 20, sigLineY)
      .stroke();
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#0F172A')
      .text('Approved By (Academic Principal)', margin + sigColWidth * 2 + 20, sigLineY + 4, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748B')
      .text(data.instituteName, margin + sigColWidth * 2 + 20, sigLineY + 14, {
        width: sigColWidth - 40,
        align: 'center',
        lineBreak: false,
      });

    doc.restore();

    // 6. Footer on all pages
    const range = doc.bufferedPageRange();
    const generatedAt = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fontSize(7.5)
        .fillColor('#64748B')
        .font('Helvetica')
        .text(
          `Page ${i + 1} of ${range.count}   •   ${data.subjectName} (${data.subjectCode}) Master Overview   •   Generated on ${generatedAt} via Edunova IMS`,
          margin,
          pageHeight - 18,
          { align: 'center', width: contentWidth, lineBreak: false },
        );
    }

    doc.end();
  });
}
