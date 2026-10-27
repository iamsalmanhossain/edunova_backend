export interface GradeResult {
  percentage: number;
  grade: string;
  gradePoint: number;
  isPassed: boolean;
}

/**
 * Standard Grading Scale (BTEB / Bangladesh Technical Education Board & Polytechnic System)
 */
export function calculateGrade(
  obtainedMarks: number,
  totalMarks: number,
  passMarks?: number | null,
): GradeResult {
  if (totalMarks <= 0) {
    throw new Error('Total marks must be greater than zero');
  }

  if (obtainedMarks < 0) {
    throw new Error('Obtained marks cannot be negative');
  }

  if (obtainedMarks > totalMarks) {
    throw new Error('Obtained marks cannot exceed total marks');
  }

  const rawPercentage = (obtainedMarks / totalMarks) * 100;
  const percentage = Math.round(rawPercentage * 100) / 100;

  // Check pass mark threshold if specified
  const meetsPassMark = passMarks != null ? obtainedMarks >= passMarks : percentage >= 40;

  if (!meetsPassMark || percentage < 40) {
    return {
      percentage,
      grade: 'F',
      gradePoint: 0.0,
      isPassed: false,
    };
  }

  if (percentage >= 80) {
    return { percentage, grade: 'A+', gradePoint: 4.0, isPassed: true };
  } else if (percentage >= 75) {
    return { percentage, grade: 'A', gradePoint: 3.75, isPassed: true };
  } else if (percentage >= 70) {
    return { percentage, grade: 'A-', gradePoint: 3.5, isPassed: true };
  } else if (percentage >= 65) {
    return { percentage, grade: 'B+', gradePoint: 3.25, isPassed: true };
  } else if (percentage >= 60) {
    return { percentage, grade: 'B', gradePoint: 3.0, isPassed: true };
  } else if (percentage >= 55) {
    return { percentage, grade: 'B-', gradePoint: 2.75, isPassed: true };
  } else if (percentage >= 50) {
    return { percentage, grade: 'C+', gradePoint: 2.5, isPassed: true };
  } else if (percentage >= 45) {
    return { percentage, grade: 'C', gradePoint: 2.25, isPassed: true };
  } else {
    return { percentage, grade: 'D', gradePoint: 2.0, isPassed: true };
  }
}
