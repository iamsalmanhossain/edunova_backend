import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';

@Policy()
export class AdminPolicy {
  /**
   * Authorize administrative operations (account management, suspensions, etc.)
   */
  manageUsers(user: AuthenticatedUserContext | null, targetInstituteId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN') return true;

    if (user.role === 'ADMIN') {
      return !targetInstituteId || user.instituteId === targetInstituteId;
    }

    return false;
  }

  /**
   * Authorize teacher approval or rejection
   */
  approveTeacher(user: AuthenticatedUserContext | null, targetInstituteId?: string): boolean {
    if (!user || user.status !== 'ACTIVE') return false;

    if (user.role === 'SUPER_ADMIN') return true;

    if (user.role === 'ADMIN') {
      return !targetInstituteId || user.instituteId === targetInstituteId;
    }

    return false;
  }
}
