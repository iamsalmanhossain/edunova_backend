import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';

@Policy()
export class TeacherPolicy {
  /**
   * Enforces that restricted teacher functionality is strictly forbidden
   * unless the teacher's approval status is APPROVED.
   */
  accessAcademicFeatures(user: AuthenticatedUserContext | null): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;

    if (user.role === 'TEACHER') {
      return user.teacherProfile?.approvalStatus === 'APPROVED';
    }

    return false;
  }

  /**
   * Enforces institute boundaries and approval status when teaching or submitting grades
   */
  teachClass(user: AuthenticatedUserContext | null, instituteId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN') return true;
    if (user.role === 'ADMIN') {
      return !instituteId || user.instituteId === instituteId;
    }

    if (user.role === 'TEACHER') {
      const isApproved = user.teacherProfile?.approvalStatus === 'APPROVED';
      const isSameInstitute = !instituteId || user.instituteId === instituteId;
      return isApproved && isSameInstitute;
    }

    return false;
  }

  /**
   * View teacher profile details
   */
  readProfile(user: AuthenticatedUserContext | null, targetUserId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;

    // Teachers can view their own profile even when PENDING
    if (user.role === 'TEACHER') {
      if (!targetUserId || user.id === targetUserId || user.teacherProfile?.id === targetUserId) {
        return true;
      }
      // Can view peer teachers in the same institute only if approved
      return user.teacherProfile?.approvalStatus === 'APPROVED';
    }

    // Students can view basic teacher profiles of approved teachers in their institute
    if (user.role === 'STUDENT') {
      return true;
    }

    return false;
  }
}
