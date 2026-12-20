/**
 * Unified Staff, Cashier & Role Directory Helper
 * Keeps `db.getEmployees()` (Cloud-synced via Firestore) and legacy
 * `localStorage.SmartERP_CashierRoster` fully synchronized so every
 * registered cashier, salesperson, manager, or role appears reliably
 * across Sidebar Shift Modal, Role Switcher, POS Terminal, and Staff HR.
 */

import { Employee, UserRole } from '../types';
import { db } from '../db';

export const ROSTER_STORAGE_KEY = 'SmartERP_CashierRoster';
export const OPEN_SUPPLIERS_SUBTAB_KEY = 'DukaOS_OpenSuppliersSubTab';
export const OPEN_STAFF_EVENT = 'dukaos-open-staff-tab';

export const ALL_USER_ROLES: UserRole[] = [
  'Super Admin',
  'Owner',
  'Manager',
  'Accountant',
  'Cashier',
  'Salesperson',
  'Storekeeper'
];

export const ASSIGNABLE_STAFF_ROLES: Exclude<UserRole, 'Super Admin'>[] = [
  'Owner',
  'Manager',
  'Accountant',
  'Cashier',
  'Salesperson',
  'Storekeeper'
];

export interface LegacyRosterItem {
  name: string;
  shift: string;
  pin?: string;
}

export interface UnifiedStaffMember {
  id?: string;
  name: string;
  role: UserRole;
  phone?: string;
  email: string;
  shift: string;
  pin?: string;
  source: 'directory' | 'roster';
  rosterIndex?: number;
}

export const normalizeShiftLabel = (shift?: string): string => {
  if (!shift || shift === 'Shift ya Asubuhi') return 'Morning Shift';
  if (shift === 'Shift ya Mchana') return 'Afternoon Shift';
  if (shift === 'Shift ya Usiku') return 'Night Shift';
  return shift;
};

export const readLegacyCashierRoster = (): LegacyRosterItem[] => {
  try {
    const raw = localStorage.getItem(ROSTER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && typeof it.name === 'string' && it.name.trim())
      .map((it) => ({
        name: String(it.name).trim(),
        shift: normalizeShiftLabel(it.shift),
        pin: it.pin && /^\d{4}$/.test(String(it.pin)) ? String(it.pin) : undefined
      }));
  } catch {
    return [];
  }
};

export const writeLegacyCashierRoster = (items: LegacyRosterItem[]): void => {
  try {
    localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // non-fatal
  }
};

export const dispatchStaffDirectoryUpdated = (): void => {
  try {
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new Event('db-update'));
  } catch {
    // ignore
  }
};

export const openStaffRolesDirectory = (setActiveTab?: (tab: string) => void): void => {
  try {
    localStorage.setItem(OPEN_SUPPLIERS_SUBTAB_KEY, 'employees');
  } catch {
    // ignore
  }
  if (setActiveTab) {
    setActiveTab('suppliers');
  }
  try {
    window.dispatchEvent(new CustomEvent(OPEN_STAFF_EVENT));
  } catch {
    // ignore
  }
};

/**
 * Returns ALL active registered staff from `db.getEmployees()` merged with
 * any legacy entries in `SmartERP_CashierRoster`, deduplicated by name.
 */
export const getAllUnifiedStaff = (defaultShift = 'Morning Shift'): UnifiedStaffMember[] => {
  const employees = db.getEmployees().filter((emp) => emp.active !== false);
  const roster = readLegacyCashierRoster();
  const rosterByName = new Map<string, { item: LegacyRosterItem; index: number }>();
  roster.forEach((item, index) => {
    const key = item.name.trim().toLowerCase();
    if (!rosterByName.has(key)) {
      rosterByName.set(key, { item, index });
    }
  });

  const seen = new Set<string>();
  const result: UnifiedStaffMember[] = [];

  employees.forEach((emp) => {
    const cleanName = (emp.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    seen.add(key);
    const matchedRoster = rosterByName.get(key);
    const validPin =
      emp.pin && /^\d{4}$/.test(emp.pin)
        ? emp.pin
        : matchedRoster?.item.pin;

    result.push({
      id: emp.id,
      name: cleanName,
      role: emp.role,
      phone: emp.phone,
      email:
        (emp.email || '').trim() ||
        `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || emp.role.toLowerCase().replace(/\s+/g, '')}@enterprise-erp.com`,
      shift: normalizeShiftLabel(matchedRoster?.item.shift || defaultShift),
      pin: validPin,
      source: 'directory',
      rosterIndex: matchedRoster?.index
    });
  });

  roster.forEach((item, index) => {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      name: item.name,
      role: 'Cashier',
      email: `${item.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cashier'}@enterprise-erp.com`,
      shift: normalizeShiftLabel(item.shift || defaultShift),
      pin: item.pin,
      source: 'roster',
      rosterIndex: index
    });
  });

  return result;
};

/**
 * Returns only legacy `SmartERP_CashierRoster` entries that have NOT yet been
 * promoted to official `db.getEmployees()` records.
 */
export const getRosterOnlyCashiers = (): LegacyRosterItem[] => {
  const empNames = new Set(
    db
      .getEmployees()
      .map((e) => (e.name || '').trim().toLowerCase())
      .filter(Boolean)
  );
  return readLegacyCashierRoster().filter(
    (item) => !empNames.has(item.name.trim().toLowerCase())
  );
};

/**
 * Keeps `SmartERP_CashierRoster` aligned when an Employee is added/updated/deleted.
 */
export const syncCashierRosterEntry = (params: {
  name: string;
  role: UserRole;
  shift?: string;
  pin?: string;
  previousName?: string;
  remove?: boolean;
}): void => {
  const roster = readLegacyCashierRoster();
  const targetKey = (params.previousName || params.name).trim().toLowerCase();
  const nextShift = normalizeShiftLabel(params.shift || 'Morning Shift');
  const cleanPin = params.pin && /^\d{4}$/.test(params.pin) ? params.pin : undefined;

  if (params.remove) {
    writeLegacyCashierRoster(roster.filter((r) => r.name.trim().toLowerCase() !== targetKey));
    return;
  }

  const isCounterRole = params.role === 'Cashier' || params.role === 'Salesperson';
  const existingIdx = roster.findIndex((r) => r.name.trim().toLowerCase() === targetKey);

  if (existingIdx !== -1) {
    const next = [...roster];
    next[existingIdx] = {
      name: params.name.trim(),
      shift: params.shift ? nextShift : roster[existingIdx].shift,
      pin: cleanPin ?? roster[existingIdx].pin
    };
    writeLegacyCashierRoster(next);
  } else if (isCounterRole) {
    writeLegacyCashierRoster([
      ...roster,
      { name: params.name.trim(), shift: nextShift, pin: cleanPin }
    ]);
  }
};

/**
 * Registers a cashier/staff member from the Sidebar Shift Modal straight into
 * BOTH `db.getEmployees()` (cloud-synced) and `SmartERP_CashierRoster`.
 */
export const registerUnifiedStaffMember = (params: {
  name: string;
  role: Exclude<UserRole, 'Super Admin'>;
  shift: string;
  pin?: string;
  phone?: string;
  userEmail: string;
}): UnifiedStaffMember => {
  const cleanName = params.name.trim();
  const cleanShift = normalizeShiftLabel(params.shift);
  const cleanPin = params.pin && /^\d{4}$/.test(params.pin) ? params.pin : undefined;
  const cleanPhone = (params.phone || '').trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || params.role.toLowerCase();
  const email = `${slug}@enterprise-erp.com`;

  const existingEmployees = db.getEmployees();
  const existing = existingEmployees.find(
    (e) => (e.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  );

  let finalId: string;
  if (existing) {
    const updatedEmp: Employee = {
      ...existing,
      name: cleanName,
      role: params.role,
      active: true,
      phone: cleanPhone || existing.phone,
      pin: cleanPin ?? existing.pin
    };
    db.updateEmployee(updatedEmp, params.userEmail);
    finalId = existing.id;
  } else {
    const newEmp: Employee = {
      id: `emp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      role: params.role,
      email,
      phone: cleanPhone,
      salary: 0,
      pin: cleanPin,
      active: true,
      attendance: {},
      leaveRequests: [],
      photoUrl: ''
    };
    db.addEmployee(newEmp, params.userEmail);
    finalId = newEmp.id;
  }

  syncCashierRosterEntry({
    name: cleanName,
    role: params.role,
    shift: cleanShift,
    pin: cleanPin
  });

  dispatchStaffDirectoryUpdated();

  return {
    id: finalId,
    name: cleanName,
    role: params.role,
    phone: cleanPhone || existing?.phone,
    email: existing?.email || email,
    shift: cleanShift,
    pin: cleanPin ?? existing?.pin,
    source: 'directory'
  };
};

/**
 * Updates a staff member's PIN across both `db.getEmployees()` and `SmartERP_CashierRoster`.
 */
export const updateUnifiedStaffPin = (
  member: UnifiedStaffMember,
  newPin: string | undefined,
  userEmail: string
): void => {
  const cleanPin = newPin && /^\d{4}$/.test(newPin) ? newPin : undefined;
  if (member.id) {
    const emp = db.getEmployees().find((e) => e.id === member.id);
    if (emp) {
      db.updateEmployee({ ...emp, pin: cleanPin }, userEmail);
    }
  } else {
    // Also match by name if directory entry exists
    const empByName = db
      .getEmployees()
      .find((e) => (e.name || '').trim().toLowerCase() === member.name.trim().toLowerCase());
    if (empByName) {
      db.updateEmployee({ ...empByName, pin: cleanPin }, userEmail);
    }
  }

  const roster = readLegacyCashierRoster();
  const nextRoster = roster.map((r) =>
    r.name.trim().toLowerCase() === member.name.trim().toLowerCase()
      ? { ...r, pin: cleanPin }
      : r
  );
  writeLegacyCashierRoster(nextRoster);
  dispatchStaffDirectoryUpdated();
};

/**
 * Removes a cashier/staff member from `SmartERP_CashierRoster` and optionally `db.getEmployees()`.
 */
export const removeUnifiedStaffMember = (
  member: UnifiedStaffMember,
  userEmail: string
): void => {
  syncCashierRosterEntry({
    name: member.name,
    role: member.role,
    remove: true
  });
  if (member.id) {
    db.deleteEmployee(member.id, userEmail);
  } else {
    const empByName = db
      .getEmployees()
      .find((e) => (e.name || '').trim().toLowerCase() === member.name.trim().toLowerCase());
    if (empByName) {
      db.deleteEmployee(empByName.id, userEmail);
    }
  }
  dispatchStaffDirectoryUpdated();
};

/**
 * Counts active registered staff per UserRole using the unified directory.
 */
export const getRoleCountsMap = (): Record<UserRole, number> => {
  const counts: Record<UserRole, number> = {
    'Super Admin': 0,
    Owner: 0,
    Manager: 0,
    Accountant: 0,
    Cashier: 0,
    Salesperson: 0,
    Storekeeper: 0
  };
  getAllUnifiedStaff().forEach((m) => {
    counts[m.role] = (counts[m.role] || 0) + 1;
  });
  return counts;
};

/**
 * Promotes all legacy `SmartERP_CashierRoster`-only cashiers into official `db.getEmployees()`.
 */
export const importLegacyRosterToEmployees = (userEmail: string): number => {
  const missing = getRosterOnlyCashiers();
  if (missing.length === 0) return 0;
  missing.forEach((item) => {
    const slug = item.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cashier';
    db.addEmployee(
      {
        id: `emp-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        name: item.name.trim(),
        role: 'Cashier',
        email: `${slug}@enterprise-erp.com`,
        phone: '',
        salary: 0,
        pin: item.pin,
        active: true,
        attendance: {},
        leaveRequests: [],
        photoUrl: ''
      },
      userEmail
    );
  });
  dispatchStaffDirectoryUpdated();
  return missing.length;
};
