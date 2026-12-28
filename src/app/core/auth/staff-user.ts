import { UserProfileResponse } from '../../api/models/user-profile-response';

export type StaffRole = 'ADMIN' | 'WAREHOUSE';

export interface StaffUser {
  readonly id: string;
  readonly username: string;
  readonly role: StaffRole;
}

/** Null for a customer, who has no business in this app. */
export function toStaffUser(profile: UserProfileResponse): StaffUser | null {
  const role = (['ADMIN', 'WAREHOUSE'] as const).find((r) => profile.roles.includes(`ROLE_${r}`));
  return role ? { id: profile.userId, username: profile.username, role } : null;
}
