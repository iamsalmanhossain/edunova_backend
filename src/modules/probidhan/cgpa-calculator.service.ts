import { BadRequestException, Injectable } from '@nestjs/common';

export interface SemesterResultInput {
  semester: number;
  gpa: number;
  isReferred?: boolean;
}

export interface SemesterWeightBreakdown {
  semester: number;
  gpa: number;
  weight: number;
  weightedPoints: number;
  isReferred: boolean;
  isSimulated: boolean;
}

export type PerformanceTrend = 'improving' | 'declining' | 'stable';

export interface PerformanceAnalytics {
  totalCompletedSemesters: number;
  trend: PerformanceTrend;
  gpaChangeFromPrevious: number | null;
  highestSemester: { semester: number; gpa: number } | null;
  lowestSemester: { semester: number; gpa: number } | null;
  referredSummary: {
    hasReferred: boolean;
    totalReferred: number;
    referredSemesters: number[];
  };
}

export interface CgpaCalculationResult {
  actualCgpa: number;
  projectedCgpa: number;
  projected8thGpaUsed: number;
  is8thSemesterSimulated: boolean;
  totalSubmittedWeight: number;
  totalProjectedWeight: number;
  breakdown: SemesterWeightBreakdown[];
  analytics: PerformanceAnalytics;
}
