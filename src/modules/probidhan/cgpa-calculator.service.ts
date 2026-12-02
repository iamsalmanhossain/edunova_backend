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

@Injectable()
export class CgpaCalculatorService {
  private static readonly DEFAULT_8TH_SEMESTER_GPA = 4.0;

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  normalizeWeights(rawWeights: unknown): Record<number, number> {
    if (!rawWeights || typeof rawWeights !== 'object' || Array.isArray(rawWeights)) {
      throw new BadRequestException('Invalid Probidhan semester weights configuration');
    }
    const record = rawWeights as Record<string, unknown>;
    const normalized: Record<number, number> = {};
    for (let sem = 1; sem <= 8; sem++) {
      const val = record[String(sem)];
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        throw new BadRequestException(`Missing or invalid weight for semester ${sem}`);
      }
      normalized[sem] = val;
    }
    return normalized;
  }
}
