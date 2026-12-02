/**
 * Shared CGPA & Performance Analytics Service (BTEB Probidhan weights)
 */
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

  /**
   * Normalize and validate semesterWeights JSON from Probidhan
   */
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

  /**
   * Calculate actual CGPA, projected CGPA (with 8th semester default 4.00 or simulated override),
   * semester breakdown, and performance analytics.
   */
  calculate(
    entries: SemesterResultInput[],
    rawWeights: unknown,
    simulated8thGpa?: number,
  ): CgpaCalculationResult {
    const weights = this.normalizeWeights(rawWeights);

    // Deduplicate by semester (latest wins if called with raw array) and sort ascending
    const bySemester = new Map<number, SemesterResultInput>();
    for (const entry of entries) {
      if (!Number.isInteger(entry.semester) || entry.semester < 1 || entry.semester > 8) {
        throw new BadRequestException('Semester must be an integer between 1 and 8');
      }
      if (!Number.isFinite(entry.gpa) || entry.gpa < 0 || entry.gpa > 4) {
        throw new BadRequestException('GPA must be a number between 0.00 and 4.00');
      }
      bySemester.set(entry.semester, {
        semester: entry.semester,
        gpa: entry.gpa,
        isReferred: entry.isReferred ?? entry.gpa === 0,
      });
    }

    const sortedEntries = Array.from(bySemester.values()).sort(
      (a, b) => a.semester - b.semester,
    );

    // 1. Actual CGPA strictly from submitted semesters
    let actualWeightedSum = 0;
    let totalSubmittedWeight = 0;
    const breakdown: SemesterWeightBreakdown[] = [];

    for (const entry of sortedEntries) {
      const weight = weights[entry.semester] ?? 0;
      const weightedPoints = this.round2((entry.gpa * weight) / 100);
      actualWeightedSum += entry.gpa * weight;
      totalSubmittedWeight += weight;

      breakdown.push({
        semester: entry.semester,
        gpa: entry.gpa,
        weight,
        weightedPoints,
        isReferred: Boolean(entry.isReferred || entry.gpa === 0),
        isSimulated: false,
      });
    }

    const actualCgpa =
      totalSubmittedWeight > 0 ? this.round2(actualWeightedSum / totalSubmittedWeight) : 0;

    // 2. Projected CGPA (with 8th semester default 4.00 or simulated8thGpa override)
    const hasSubmitted8th = bySemester.has(8);
    const submitted8thGpa = bySemester.get(8)?.gpa;
    const is8thSemesterSimulated = simulated8thGpa !== undefined || !hasSubmitted8th;
    const projected8thGpaUsed =
      simulated8thGpa !== undefined
        ? simulated8thGpa
        : hasSubmitted8th
          ? (submitted8thGpa as number)
          : CgpaCalculatorService.DEFAULT_8TH_SEMESTER_GPA;

    let projectedWeightedSum = 0;
    let totalProjectedWeight = 0;

    for (const item of breakdown) {
      if (item.semester === 8 && simulated8thGpa !== undefined) {
        // Override 8th semester with simulated GPA for projection
        projectedWeightedSum += projected8thGpaUsed * item.weight;
        totalProjectedWeight += item.weight;
      } else {
        projectedWeightedSum += item.gpa * item.weight;
        totalProjectedWeight += item.weight;
      }
    }

    if (!hasSubmitted8th) {
      const eighthWeight = weights[8] ?? 0;
      projectedWeightedSum += projected8thGpaUsed * eighthWeight;
      totalProjectedWeight += eighthWeight;

      breakdown.push({
        semester: 8,
        gpa: projected8thGpaUsed,
        weight: eighthWeight,
        weightedPoints: this.round2((projected8thGpaUsed * eighthWeight) / 100),
        isReferred: projected8thGpaUsed === 0,
        isSimulated: true,
      });
    }

    const projectedCgpa =
      totalProjectedWeight > 0 ? this.round2(projectedWeightedSum / totalProjectedWeight) : 0;

    // 3. Performance Analytics (based strictly on submitted semesters)
    const analytics = this.computeAnalytics(sortedEntries);

    return {
      actualCgpa,
      projectedCgpa,
      projected8thGpaUsed,
      is8thSemesterSimulated,
      totalSubmittedWeight,
      totalProjectedWeight,
      breakdown,
      analytics,
    };
  }

  private computeAnalytics(sortedEntries: SemesterResultInput[]): PerformanceAnalytics {
    const totalCompletedSemesters = sortedEntries.length;

    if (totalCompletedSemesters === 0) {
      return {
        totalCompletedSemesters: 0,
        trend: 'stable',
        gpaChangeFromPrevious: null,
        highestSemester: null,
        lowestSemester: null,
        referredSummary: {
          hasReferred: false,
          totalReferred: 0,
          referredSemesters: [],
        },
      };
    }

    let trend: PerformanceTrend = 'stable';
    let gpaChangeFromPrevious: number | null = null;

    if (totalCompletedSemesters >= 2) {
      const latest = sortedEntries[totalCompletedSemesters - 1];
      const previous = sortedEntries[totalCompletedSemesters - 2];
      const diff = this.round2(latest.gpa - previous.gpa);
      gpaChangeFromPrevious = diff;

      if (diff > 0) {
        trend = 'improving';
      } else if (diff < 0) {
        trend = 'declining';
      } else {
        trend = 'stable';
      }
    }

    let highest = sortedEntries[0];
    let lowest = sortedEntries[0];
    const referredSemesters: number[] = [];

    for (const entry of sortedEntries) {
      if (entry.gpa > highest.gpa) highest = entry;
      if (entry.gpa < lowest.gpa) lowest = entry;
      if (entry.isReferred || entry.gpa === 0) {
        referredSemesters.push(entry.semester);
      }
    }

    return {
      totalCompletedSemesters,
      trend,
      gpaChangeFromPrevious,
      highestSemester: { semester: highest.semester, gpa: highest.gpa },
      lowestSemester: { semester: lowest.semester, gpa: lowest.gpa },
      referredSummary: {
        hasReferred: referredSemesters.length > 0,
        totalReferred: referredSemesters.length,
        referredSemesters,
      },
    };
  }
}
