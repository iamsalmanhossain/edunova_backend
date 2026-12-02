import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const REQUIRED_SEMESTER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

@ValidatorConstraint({ name: 'isValidSemesterWeights', async: false })
export class IsValidSemesterWeightsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
  }

  defaultMessage(): string {
    return 'semesterWeights must be a valid object';
  }
}
