'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FolderOpen,
  Package,
  RefreshCw,
  ShieldOff,
  StopCircle,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/admin-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminControlsPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [last, setLast] = useState<Record<string, unknown> | null>(null);

  const system = useQuery({ queryKey: ['admin-system'], queryFn: adminApi.system });
  const backups = useQuery({ queryKey: ['admin-backups'], queryFn: adminApi.backups.list });
  const trash = useQuery({ queryKey: ['admin-trash'], queryFn: adminApi.trash.list });

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin-system'] }),
      qc.invalidateQueries({ queryKey: ['admin-backups'] }),
      qc.invalidateQueries({ queryKey: ['admin-trash'] }),
      qc.invalidateQueries({ queryKey: ['admin-overview'] }),
      qc.invalidateQueries({ queryKey: ['admin-users'] }),
    ]);
  };

  const run = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    try {
      const data = (await fn()) as Record<string, unknown>;
      setLast({ action: key, ...(data && typeof data === 'object' ? data : { ok: true }) });
      if (data && typeof data === 'object' && data.ok === false) {
        toast.error(String(data.error || `${key} failed`));
      } else {
        toast.success(okMsg || `${key} completed`);
      }
      await refreshAll();
    } catch (e) {
      toast.error((e as Error).message);
      setLast({ action: key, ok: false, error: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const exportJson = async () => {
    setBusy('export');
    try {
      const data = await adminApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `admin-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Full backup JSON downloaded');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const importFile = async (file: File) => {
    setBusy('import');
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      const result = await adminApi.importData(parsed, overwrite);
      setLast({ action: 'import', ...(result as object) });
      toast.success(overwrite ? 'Imported with overwrite' : 'Imported (merge)');
      await refreshAll();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const st = system.data;
  const can = (action: string) => (st?.actions ? !!st.actions[action] : false);

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">System controls</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Operator tools for backups, migration, trash, sessions, and maintenance. Not linked to any
          business account.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Port" value={String(st?.port ?? '—')} />
        <MiniStat label="Uptime" value={st ? `${st.uptimeSec}s` : '—'} />
        <MiniStat label="Admin sessions" value={String(st?.adminSessions ?? '—')} />
        <MiniStat
          label="Users"
          value={
            st
              ? `${st.users.active}/${st.users.total} active`
              : '—'
          }
        />
        <MiniStat label="Backups" value={String(st?.backupCount ?? '—')} />
        <MiniStat label="Trash" value={String(st?.trashCount ?? '—')} />
        <MiniStat label="Platform" value={String(st?.platform ?? '—')} />
        <MiniStat label="Node" value={String(st?.node ?? '—')} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Migration &amp; backups
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Action
            icon={<Download className="h-4 w-4" />}
            title="Export full JSON"
            body="Download bills, clients, products, profiles, and managed users."
            label={busy === 'export' ? 'Exporting…' : 'Export backup'}
            disabled={!!busy}
            onClick={exportJson}
            primary
          />
          <Action
            icon={<Upload className="h-4 w-4" />}
            title="Import JSON"
            body="Merge or overwrite from an admin/workspace backup file."
            label={busy === 'import' ? 'Importing…' : 'Import backup'}
            disabled={!!busy}
            onClick={() => fileRef.current?.click()}
          >
            <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(e) => setOverwrite(e.target.checked)}
              />
              Overwrite matching ids
            </label>
          </Action>
          <Action
            icon={<Package className="h-4 w-4" />}
            title="Daily snapshot"
            body="Write a dated snapshot under data/backups."
            label={busy === 'snapshot' ? 'Saving…' : 'Snapshot now'}
            disabled={!!busy}
            onClick={() => run('snapshot', () => adminApi.backups.now(), 'Snapshot saved')}
          />
          <Action
            icon={<Download className="h-4 w-4" />}
            title="ZIP backup (Documents)"
            body="Launcher script ZIP into Documents → FreeGSTBill Backups."
            label={!can('backup') ? 'Not available' : busy === 'zip' ? 'Backing up…' : 'Create ZIP'}
            disabled={!!busy || !can('backup')}
            onClick={() => run('zip', () => adminApi.launchScript('backup'))}
          />
          <Action
            icon={<Package className="h-4 w-4" />}
            title="Move to another PC"
            body="Export migrate ZIP via launcher script (when installed)."
            label={!can('move') ? 'Not available' : busy === 'move' ? 'Exporting…' : 'Export for move'}
            disabled={!!busy || !can('move')}
            onClick={() => run('move', () => adminApi.launchScript('move'))}
          />
          <Action
            icon={<Upload className="h-4 w-4" />}
            title="Restore backup ZIP"
            body="Pick a FreeGSTBill backup ZIP through the launcher."
            label={!can('restore') ? 'Not available' : busy === 'restore-zip' ? 'Restoring…' : 'Choose ZIP'}
            disabled={!!busy || !can('restore')}
            onClick={() => run('restore-zip', () => adminApi.launchScript('restore'))}
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Dated snapshots</CardTitle>
          <Badge variant="secondary">{backups.data?.length || 0}</Badge>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2">Date</th>
                <th className="pb-2">Modified</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(backups.data || []).map((b) => (
                <tr key={b.date} className="border-t">
                  <td className="py-2 font-medium">{b.date}</td>
                  <td className="py-2 text-xs text-muted-foreground">
                    {b.mtime ? new Date(b.mtime).toLocaleString('en-IN') : '—'}
                  </td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!!busy}
                        onClick={() => {
                          if (confirm(`Restore snapshot ${b.date}? Current data is snapshotted first.`)) {
                            void run(`restore-${b.date}`, () => adminApi.backups.restore(b.date), `Restored ${b.date}`);
                          }
                        }}
                      >
                        Restore
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => {
                          if (confirm(`Delete snapshot ${b.date}?`)) {
                            void run(`del-${b.date}`, () => adminApi.backups.remove(b.date), 'Snapshot deleted');
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!(backups.data && backups.data.length) ? (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-muted-foreground">
                    No snapshots yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Maintenance
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Action
            icon={<ShieldOff className="h-4 w-4" />}
            title="Revoke other admin sessions"
            body="Sign out every admin session except this one."
            label={busy === 'revoke' ? 'Revoking…' : 'Revoke others'}
            disabled={!!busy}
            onClick={() =>
              run('revoke', () => adminApi.revokeOtherSessions(), 'Other admin sessions revoked')
            }
          />
          <Action
            icon={<ShieldOff className="h-4 w-4" />}
            title="Disable expired users"
            body="Mark workspace users past their plan expiry as disabled."
            label={busy === 'disable-expired' ? 'Working…' : 'Disable expired'}
            disabled={!!busy}
            onClick={() =>
              run(
                'disable-expired',
                () => adminApi.users.disableExpired(),
                'Expired users disabled',
              )
            }
          />
          <Action
            icon={<FolderOpen className="h-4 w-4" />}
            title="Open data folder"
            body="Reveal the local data directory in Finder / Explorer."
            label="Open"
            disabled={!!busy}
            onClick={() => run('open-data', () => adminApi.openDataFolder(), 'Opened data folder')}
          />
          <Action
            icon={<FolderOpen className="h-4 w-4" />}
            title="Open backups folder"
            body="Reveal Documents → FreeGSTBill Backups."
            label="Open"
            disabled={!!busy}
            onClick={() =>
              run('open-backups', () => adminApi.openBackupsFolder(), 'Opened backups folder')
            }
          />
          <Action
            icon={<RefreshCw className="h-4 w-4" />}
            title="Update software"
            body="Run the update launcher script when available."
            label={!can('update') ? 'Not available' : busy === 'update' ? 'Updating…' : 'Update now'}
            disabled={!!busy || !can('update')}
            onClick={() => run('update', () => adminApi.launchScript('update'))}
          />
          <Action
            icon={<StopCircle className="h-4 w-4" />}
            title="Stop server"
            body="Shut down the local API process."
            label={!can('stop') ? 'Not available' : busy === 'stop' ? 'Stopping…' : 'Stop server'}
            disabled={!!busy || !can('stop')}
            onClick={() => {
              if (confirm('Stop the API server? The admin panel will disconnect.')) {
                void run('stop', () => adminApi.launchScript('stop'));
              }
            }}
            danger
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Trash2 className="h-4 w-4" /> Invoice trash
          </CardTitle>
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy || !(trash.data && trash.data.length)}
            onClick={() => {
              if (confirm('Permanently empty invoice trash?')) {
                void run('empty-trash', () => adminApi.trash.empty(), 'Trash emptied');
              }
            }}
          >
            Empty trash
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2">Invoice</th>
                <th className="pb-2">Customer</th>
                <th className="pb-2">Trashed</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(trash.data || []).map((t) => (
                <tr key={t.id} className="border-t">
                  <td className="py-2 font-medium">{t.invoiceNumber || t.id}</td>
                  <td className="py-2">{t.clientName || '—'}</td>
                  <td className="py-2 text-xs text-muted-foreground">
                    {t._trashedAt ? new Date(t._trashedAt).toLocaleString('en-IN') : '—'}
                  </td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!!busy}
                        onClick={() =>
                          run(`restore-trash-${t.id}`, () => adminApi.trash.restore(t.id), 'Restored from trash')
                        }
                      >
                        Restore
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => {
                          if (confirm('Permanently delete this trashed invoice?')) {
                            void run(`del-trash-${t.id}`, () => adminApi.trash.remove(t.id), 'Deleted');
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!(trash.data && trash.data.length) ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted-foreground">
                    Trash is empty.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {st?.dataFolder ? (
        <p className="text-xs text-muted-foreground">Data folder: <code>{st.dataFolder}</code></p>
      ) : null}

      {last ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last action result</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(last, null, 2)}
            </pre>
          </CardContent>
        </Card>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importFile(f);
        }}
      />
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-lg font-semibold">{value}</CardContent>
    </Card>
  );
}

function Action({
  icon,
  title,
  body,
  label,
  onClick,
  disabled,
  primary,
  danger,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="text-amber-600 dark:text-amber-400">{icon}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="flex-1 text-sm text-muted-foreground">{body}</p>
        {children}
        <Button
          variant={primary ? 'default' : danger ? 'destructive' : 'outline'}
          className={primary ? 'bg-amber-500 text-slate-950 hover:bg-amber-400' : undefined}
          disabled={disabled}
          onClick={onClick}
        >
          {label}
        </Button>
      </CardContent>
    </Card>
  );
}
