export type RoleCode = 'super_admin' | 'manager' | 'staff' | 'agent' | 'customer';

export interface SessionProfile {
  id: string;
  email: string | null;
  username: string | null;
  fullName: string | null;
  role: RoleCode;
  preferredLanguage: 'en' | 'ur' | 'ar';
  mustChangePassword: boolean;
  /** Effective office permissions (role defaults + per-user overrides). Filled by requireOffice(). */
  permissions?: string[];
}
