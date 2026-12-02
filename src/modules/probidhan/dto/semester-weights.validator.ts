import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const REQUIRED_SEMESTER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

@ValidatorConstraint({ name: 'isValidSemesterWeights', async: false })
export class IsValidSemesterWeightsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }
    const record = value as Record<string, unknown>;
    if (Object.keys(record).length !== REQUIRED_SEMESTER_KEYS.length) {
      return false;
    }
    for (const semKey of REQUIRED_SEMESTER_KEYS) {
      if (!(semKey in record)) return false;
      const weight = record[semKey];
      if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 100) {
        return false;
      }
    }
    return true;
  }

  defaultMessage(): string {
    return 'semesterWeights must contain keys "1" through "8" with numeric values (0-100)';
  }
}
