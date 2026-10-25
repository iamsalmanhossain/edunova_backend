import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';

@Policy()
export class StudentPolicy {
  /**
   * Evaluates if caller can view a student profile
   */
  readProfile(user: AuthenticatedUserContext | null, targetUserId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    // Super Admin can view all
    if (user.role === 'SUPER_ADMIN') return true;

    // Admin can view students in their own institute
    if (user.role === 'ADMIN') return true;

    // Approved Teachers can view students in their institute
    if (user.role === 'TEACHER') {
      return user.teacherProfile?.approvalStatus === 'APPROVED';
    }

    // Students can only view their own profile
    if (user.role === 'STUDENT') {
      if (!targetUserId) return true;
      return user.id === targetUserId || user.studentProfile?.id === targetUserId;
    }

    return false;
  }

  /**
   * Evaluates if caller can update student profile fields
   */
  updateProfile(user: AuthenticatedUserContext | null, targetUserId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;

    // Students can only update their own profile
    if (user.role === 'STUDENT') {
      if (!targetUserId) return true;
      return user.id === targetUserId || user.studentProfile?.id === targetUserId;
    }

    return false;
  }

  /**
   * Evaluates access to confidential academic records (grades, marks, transcripts)
   */
  viewAcademicRecords(user: AuthenticatedUserContext | null, targetUserId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN') return true;
    if (user.role === 'ADMIN') return true;

    // Only approved teachers can view academic records
    if (user.role === 'TEACHER') {
      return user.teacherProfile?.approvalStatus === 'APPROVED';
    }

    // Students can strictly only view their own records
    if (user.role === 'STUDENT') {
      if (!targetUserId) return true;
      return user.id === targetUserId || user.studentProfile?.id === targetUserId;
    }

    return false;
  }
}
