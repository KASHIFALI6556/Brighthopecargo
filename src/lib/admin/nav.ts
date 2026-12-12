export interface AdminNavItem { href: string; key: string; icon: string; perms?: string[]; built: boolean }

/** Sidebar order is the one requested in the Phase 3 brief. `perms`: shown if the user holds ANY of them. */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: '/admin', key: 'dashboard', icon: 'dashboard', built: true },
  { href: '/admin/requests', key: 'requests', icon: 'requests', perms: ['requests.view'], built: true },
  { href: '/admin/bookings', key: 'bookings', icon: 'bookings', perms: ['bookings.view', 'bookings.manage'], built: true },
  { href: '/admin/customers', key: 'customers', icon: 'customers', perms: ['customers.view', 'customers.manage', 'bookings.view'], built: true },
  { href: '/admin/shipments', key: 'shipments', icon: 'shipments', perms: ['shipments.view', 'shipments.update'], built: true },
  { href: '/admin/products', key: 'products', icon: 'products', perms: ['products.view', 'products.manage'], built: true },
  { href: '/admin/manage/categories', key: 'categories', icon: 'categories', perms: ['products.manage', 'products.view'], built: true },
  { href: '/admin/orders', key: 'orders', icon: 'orders', perms: ['orders.view', 'orders.manage'], built: true },
  { href: '/admin/payments', key: 'payments', icon: 'payments', perms: ['payments.view', 'payments.record'], built: true },
  { href: '/admin/expenses', key: 'expenses', icon: 'expenses', perms: ['expenses.view'], built: true },
  { href: '/admin/receipts', key: 'receipts', icon: 'receipts', perms: ['receipts.issue', 'payments.view', 'bookings.view'], built: true },
  { href: '/admin/agents', key: 'agents', icon: 'agents', perms: ['agents.manage'], built: true },
  { href: '/admin/hubs', key: 'hubs', icon: 'hubs', perms: ['hubs.manage', 'agents.manage'], built: true },
  { href: '/admin/manifests', key: 'manifests', icon: 'manifests', perms: ['shipments.view', 'shipments.update'], built: true },
  { href: '/admin/agent-collections', key: 'collections', icon: 'collections', perms: ['payments.verify', 'payments.view'], built: true },
  { href: '/admin/staff', key: 'staff', icon: 'staff', perms: ['staff.manage'], built: true },
  { href: '/admin/notifications', key: 'notifications', icon: 'notifications', built: true },
  { href: '/admin/reports', key: 'reports', icon: 'reports', perms: ['reports.view', 'expenses.view'], built: true },
  { href: '/admin/website', key: 'website', icon: 'website', perms: ['website.manage'], built: true },
  { href: '/admin/settings', key: 'settings', icon: 'settings', perms: ['settings.manage'], built: true },
  { href: '/admin/audit', key: 'audit', icon: 'audit', perms: ['audit.view'], built: true },
];
