export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  subscriptionActive?: boolean;
  plan?: string;
  planLabel?: string;
  createdAt?: string | null;
  expiresAt?: string | null;
  status?: string;
};

/** Local offline install treats workspace owner as admin. */
export function isAdminRole(role?: string | null) {
  return role === 'admin' || role === 'owner';
}
