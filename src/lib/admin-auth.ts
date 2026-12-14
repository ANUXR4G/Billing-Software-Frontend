const TOKEN_KEY = 'gst_admin_token';
const USER_KEY = 'gst_admin_user';

export type AdminSession = {
  username: string;
  mustChangePassword?: boolean;
};

export function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
}

export function getAdminSession(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch {
    return null;
  }
}

export function setAdminSession(token: string, user: AdminSession, remember = true) {
  const store = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  store.setItem(TOKEN_KEY, token);
  store.setItem(USER_KEY, JSON.stringify(user));
  other.removeItem(TOKEN_KEY);
  other.removeItem(USER_KEY);
  document.cookie = 'gst_admin_session=1; path=/; SameSite=Lax';
  // Keep admin completely unlinked from workspace login/session.
  localStorage.removeItem('gst_session_user');
  sessionStorage.removeItem('gst_session_user');
  document.cookie = 'gst_session=; path=/; Max-Age=0';
}

export function clearAdminSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  document.cookie = 'gst_admin_session=; path=/; Max-Age=0';
}

export async function adminFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let body: { error?: string; code?: string } | null = null;
    try {
      body = await res.json();
    } catch {
      /* ignore */
    }
    const err = new Error(body?.error || `API error: ${res.status}`) as Error & {
      status: number;
      code?: string;
    };
    err.status = res.status;
    err.code = body?.code;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const adminApi = {
  login: (username: string, password: string) =>
    adminFetch<{
      token: string;
      username: string;
      mustChangePassword: boolean;
      expiresInSec: number;
    }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => adminFetch('/api/admin/logout', { method: 'POST', body: JSON.stringify({}) }),
  me: () =>
    adminFetch<{ username: string; mustChangePassword: boolean }>('/api/admin/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    adminFetch('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  overview: () =>
    adminFetch<{
      counts: Record<string, number>;
      business: { name: string; gstin: string; state: string };
      admin: { username: string };
    }>('/api/admin/overview'),
  directory: () =>
    adminFetch<{
      businesses: Array<{
        id: string;
        name: string;
        legalName?: string;
        gstin: string;
        state: string;
        email?: string;
        phone?: string;
        address?: string;
        kind: 'active' | 'saved';
      }>;
      customers: Array<{
        id: string;
        name: string;
        gstin: string;
        state: string;
        email?: string;
        phone?: string;
        address?: string;
      }>;
      counts: { businesses: number; customers: number };
    }>('/api/admin/directory'),
  userPlans: () =>
    adminFetch<Array<{ id: string; label: string; months: number | null }>>('/api/admin/user-plans'),
  users: {
    list: () => adminFetch<AdminManagedUser[]>('/api/admin/users'),
    create: (body: {
      name: string;
      email: string;
      username?: string;
      password: string;
      plan: string;
    }) =>
      adminFetch<{ success: boolean; user: AdminManagedUser }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      id: string,
      body: Partial<{
        name: string;
        email: string;
        username: string;
        password: string;
        plan: string;
        active: boolean;
        renewFrom: 'now' | 'expiry';
      }>,
    ) =>
      adminFetch<{ success: boolean; user: AdminManagedUser }>(
        `/api/admin/users/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(body) },
      ),
    remove: (id: string) =>
      adminFetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    disableExpired: () =>
      adminFetch<{ success: boolean; disabled: number }>('/api/admin/users/disable-expired', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
  },
  system: () =>
    adminFetch<{
      platform: string;
      node: string;
      pid: number;
      uptimeSec: number;
      port: number;
      dataFolder: string;
      adminSessions: number;
      users: { total: number; active: number; expired: number; disabled: number };
      trashCount: number;
      backupCount: number;
      controlScriptsAvailable: boolean;
      actions: Record<string, boolean>;
    }>('/api/admin/system'),
  revokeOtherSessions: () =>
    adminFetch<{ success: boolean; revoked: number }>('/api/admin/sessions/revoke-all', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  backups: {
    list: () =>
      adminFetch<Array<{ date: string; mtime?: string; size?: number }>>('/api/admin/backups'),
    now: () => adminFetch('/api/admin/backups/now', { method: 'POST', body: JSON.stringify({}) }),
    restore: (date: string) =>
      adminFetch(`/api/admin/backups/${encodeURIComponent(date)}/restore`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    remove: (date: string) =>
      adminFetch(`/api/admin/backups/${encodeURIComponent(date)}`, { method: 'DELETE' }),
  },
  exportData: () => adminFetch<Record<string, unknown>>('/api/admin/export'),
  importData: (payload: Record<string, unknown>, overwrite = false) =>
    adminFetch<Record<string, unknown>>(`/api/admin/import${overwrite ? '?overwrite=1' : ''}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  trash: {
    list: () =>
      adminFetch<
        Array<{ id: string; invoiceNumber?: string; clientName?: string; total?: number; _trashedAt?: string }>
      >('/api/admin/trash'),
    restore: (id: string) =>
      adminFetch(`/api/admin/trash/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    remove: (id: string) =>
      adminFetch(`/api/admin/trash/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    empty: () =>
      adminFetch<{ success: boolean; removed: number }>('/api/admin/trash/empty', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
  },
  openDataFolder: () =>
    adminFetch<Record<string, unknown>>('/api/admin/open-data-folder', { method: 'POST' }),
  openBackupsFolder: () =>
    adminFetch<Record<string, unknown>>('/api/admin/open-backups-folder', { method: 'POST' }),
  launchScript: (action: 'update' | 'restore' | 'move' | 'stop' | 'backup') =>
    adminFetch<Record<string, unknown>>('/api/admin/launch-script', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
};

export type AdminManagedUser = {
  id: string;
  name: string;
  email: string;
  username: string;
  role: string;
  plan: string;
  planLabel: string;
  createdAt: string | null;
  expiresAt: string | null;
  updatedAt: string | null;
  active: boolean;
  subscriptionActive: boolean;
  status: 'active' | 'expired' | 'disabled';
};
