import type { RoleCode } from '@/types';

/** UI-level mirror of the DB role_permissions table. The database (RLS) remains the source of truth. */
export const ADMIN_ROLES: RoleCode[] = ['super_admin', 'manager', 'staff'];
export const AGENT_ROLES: RoleCode[] = ['agent'];

export const portalHome = (role: RoleCode): string =>
  ADMIN_ROLES.includes(role) ? '/admin' : role === 'agent' ? '/agent' : '/';

const MATRIX: Record<RoleCode, readonly string[]> = {
  super_admin: ['*'],
  manager: ['bookings.manage', 'shipments.update', 'manifests.manage', 'customers.manage', 'products.manage', 'orders.manage', 'payments.verify', 'receipts.issue', 'reports.view'],
  staff: ['bookings.manage', 'shipments.update', 'customers.manage', 'orders.manage', 'receipts.issue'],
  agent: ['bookings.manage', 'shipments.update'],
  customer: [],
};
export const can = (role: RoleCode, permission: string) => MATRIX[role].includes('*') || MATRIX[role].includes(permission);
