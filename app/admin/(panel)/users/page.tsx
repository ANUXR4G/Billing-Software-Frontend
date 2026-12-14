'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi, type AdminManagedUser } from '@/lib/admin-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function formatStamp(iso: string | null | undefined) {
  if (!iso) return 'Lifetime';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function statusVariant(status: AdminManagedUser['status']) {
  if (status === 'active') return 'success' as const;
  if (status === 'expired') return 'warning' as const;
  return 'destructive' as const;
}

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    username: '',
    password: '',
    plan: '1m',
  });

  const plans = useQuery({ queryKey: ['admin-user-plans'], queryFn: adminApi.userPlans });
  const users = useQuery({ queryKey: ['admin-users'], queryFn: adminApi.users.list });

  const create = useMutation({
    mutationFn: () =>
      adminApi.users.create({
        name: form.name.trim(),
        email: form.email.trim(),
        username: form.username.trim() || undefined,
        password: form.password,
        plan: form.plan,
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(`Created ${res.user.name} · ${res.user.planLabel}`);
      setForm({ name: '', email: '', username: '', password: '', plan: form.plan });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const patch = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: Parameters<typeof adminApi.users.update>[1];
    }) => adminApi.users.update(id, body),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('User updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.users.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('User deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    const rows = users.data || [];
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((u) =>
      [u.name, u.email, u.username, u.planLabel, u.status]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [users.data, q]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Users &amp; plans</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create workspace logins with access for 1 month, 3 months, 6 months, 1 year, or lifetime.
          These are separate from the Admin Panel account (admin never belongs to a business).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create user</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Business / person name"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="user@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Username (optional)</Label>
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="Defaults from email"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Password</Label>
              <Input
                required
                type="password"
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 6 characters"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Access plan</Label>
              <div className="flex flex-wrap gap-2">
                {(plans.data || []).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setForm({ ...form, plan: p.id })}
                    className={`rounded-lg border px-3 py-2 text-sm transition ${
                      form.plan === p.id
                        ? 'border-amber-500 bg-amber-500/15 font-medium text-amber-800 dark:text-amber-300'
                        : 'border-border hover:border-amber-400/50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Created timestamp is set now. Expiry is calculated from the selected plan (lifetime =
                no expiry).
              </p>
            </div>
            <div className="md:col-span-2">
              <Button
                type="submit"
                className="bg-amber-500 text-slate-950 hover:bg-amber-400"
                disabled={create.isPending}
              >
                {create.isPending ? 'Creating…' : 'Create user'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">
            All users ({users.data?.length ?? 0})
          </CardTitle>
          <Input
            className="max-w-xs"
            placeholder="Search users…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3">User</th>
                <th className="pb-2 pr-3">Plan</th>
                <th className="pb-2 pr-3">Created</th>
                <th className="pb-2 pr-3">Expires</th>
                <th className="pb-2 pr-3">Status</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-t align-top">
                  <td className="py-3 pr-3">
                    <div className="font-medium">{u.name}</div>
                    <div className="text-xs text-muted-foreground">{u.email || u.username}</div>
                  </td>
                  <td className="py-3 pr-3">{u.planLabel}</td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs">{formatStamp(u.createdAt)}</td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs">
                    {u.expiresAt ? formatStamp(u.expiresAt) : 'Lifetime'}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge variant={statusVariant(u.status)} className="capitalize">
                      {u.status}
                    </Badge>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <select
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        defaultValue=""
                        disabled={patch.isPending}
                        onChange={(e) => {
                          const plan = e.target.value;
                          if (!plan) return;
                          patch.mutate({ id: u.id, body: { plan, renewFrom: 'now' } });
                          e.target.value = '';
                        }}
                      >
                        <option value="">Renew / change plan…</option>
                        {(plans.data || []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={patch.isPending}
                        onClick={() =>
                          patch.mutate({ id: u.id, body: { active: u.status === 'disabled' } })
                        }
                      >
                        {u.status === 'disabled' ? 'Enable' : 'Disable'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (confirm(`Delete user ${u.name}?`)) remove.mutate(u.id);
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!users.isLoading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    No users yet. Create one above.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
