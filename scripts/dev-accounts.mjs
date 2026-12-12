// DEVELOPMENT / TESTING ONLY. Used exclusively by scripts/seed-dev.mjs.
// Never imported by application code, never deployed. Every account is forced to change its password at first login.
export const DEV_ACCOUNTS = [
  { username: 'haroon',     password: '1234',        role: 'super_admin', name: 'Haroon (Dev Super Admin)' },
  { username: 'superadmin', password: 'bhc@2026',    role: 'super_admin', name: 'Super Admin (Dev)' },
  { username: 'manager',    password: 'manager123',  role: 'manager',     name: 'Manager (Dev)' },
  { username: 'staff',      password: 'staff123',    role: 'staff',       name: 'Staff (Dev)' },
  { username: 'agent_pk',   password: 'agent123',    role: 'agent',       name: 'Agent Pakistan (Dev)',   hubs: ['PK-HUB'] },
  { username: 'agent_in',   password: 'agent123',    role: 'agent',       name: 'Agent India (Dev)',      hubs: ['IN-HUB'] },
  { username: 'agent_bd',   password: 'agent123',    role: 'agent',       name: 'Agent Bangladesh (Dev)', hubs: ['BD-HUB'] },
  { username: 'agent_all',  password: 'agent123',    role: 'agent',       name: 'Agent All Hubs (Dev)',   allHubs: true },
];

// Demo head-office hub. The country hubs (PK-HUB, IN-HUB, BD-HUB) are created by migration 0011 and are what the dev agents are assigned to;
// the Super Admin can rename them or add more under Admin → Hubs.
export const DEV_HUBS = [
  { code: 'BH-MNM', name: 'Manama (Head Office)', country: 'BH', is_origin: true },
];
