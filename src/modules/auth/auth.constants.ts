export const OTP_PURPOSES = {
  EMAIL_VERIFICATION: 'email_verification',
  PASSWORD_RESET: 'password_reset',
} as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[keyof typeof OTP_PURPOSES];

export interface AuthenticatedUserContext {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'STUDENT';
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'DEACTIVATED';
  instituteId?: string;
  studentProfile?: {
    id: string;
    studentId?: string | null;
    department?: string | null;
    semester?: number | null;
    shift?: string | null;
    instituteId: string;
  } | null;
  teacherProfile?: {
    id: string;
    department?: string | null;
    designation?: string | null;
    approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
    instituteId: string;
  } | null;
}
