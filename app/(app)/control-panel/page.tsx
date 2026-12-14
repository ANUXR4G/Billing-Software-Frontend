'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  Package,
  RefreshCw,
  StopCircle,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type ControlStatus = {
  error?: string;
  platform?: string;
  node?: string;
  port?: number | string;
  dataSizeBytes?: number;
  launcherType?: string;
  controlScriptsAvailable?: boolean;
  actions?: Record<string, boolean>;
  dataFolder?: string;
};

function formatSize(bytes?: number) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function backupLabel(b: string | { date?: string; name?: string }) {
  if (typeof b === 'string') return b;
  return b.date || b.name || JSON.stringify(b);
}

export default function ControlPanelPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<Record<string, unknown> | null>(null);
  const [overwriteImport, setOverwriteImport] = useState(false);

  const health = useQuery({ queryKey: ['health'], queryFn: api.control.health });
  const backups = useQuery({ queryKey: ['backups'], queryFn: api.control.backups });
  const status = useQuery({ queryKey: ['control-status'], queryFn: api.control.status });
  const st = (status.data || {}) as ControlStatus;

  const scriptsUnavailable = status.data && !st.controlScriptsAvailable;
  const can = (action: string) => (st.actions ? !!st.actions[action] : !scriptsUnavailable);

  const run = async (key: string, fn: () => Promise<Record<string, unknown> | unknown>) => {
    setBusy(key);
    setLastResult(null);
    try {
      const data = (await fn()) as Record<string, unknown>;
      setLastResult({ action: key, ...(data && typeof data === 'object' ? data : { ok: true }) });
      if (data && typeof data === 'object' && 'ok' in data && data.ok === false) {
        toast.error(`${key} failed — ${String(data.error || 'see details')}`);
      } else {
        toast.success(`${pretty(key)} completed`);
      }
      await qc.invalidateQueries({ queryKey: ['backups'] });
      await qc.invalidateQueries({ queryKey: ['control-status'] });
    } catch (e) {
      setLastResult({ action: key, ok: false, error: (e as Error).message });
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const backupNow = useMutation({
    mutationFn: api.control.backupNow,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['backups'] });
      toast.success('Daily snapshot created in data/backups');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportJson = async () => {
    setBusy('export-json');
    try {
      const data = await api.migration.exportAll();
      const blob = new Blob(
        [JSON.stringify({ ...data, __freegstbill_backup: true }, null, 2)],
        { type: 'application/json' },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `freegstbill-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup JSON downloaded — copy this file to migrate to another PC');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const importJsonFile = async (file: File) => {
    setBusy('import-json');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || (!parsed.bills && !parsed.profile && !parsed.__freegstbill_backup)) {
        throw new Error('This does not look like a Free GST Billing backup file');
      }
      const result = await api.migration.importAll(parsed, overwriteImport);
      setLastResult({ action: 'import-json', ok: true, ...(result as object) });
      toast.success(
        overwriteImport
          ? 'Backup imported (overwrite mode)'
          : 'Backup merged — existing records with the same id were skipped',
      );
      await qc.invalidateQueries({ queryKey: ['invoices'] });
      await qc.invalidateQueries({ queryKey: ['customers'] });
      await qc.invalidateQueries({ queryKey: ['products'] });
      await qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const pretty = (a: string) =>
    ({
      backup: 'ZIP backup',
      update: 'Update',
      restore: 'Restore ZIP',
      move: 'Move / migrate export',
      stop: 'Stop server',
      'open-data-folder': 'Open data folder',
      'open-backups-folder': 'Open backups folder',
      'export-json': 'JSON export',
      'import-json': 'JSON import',
    })[a] || a;

  const label = (a: string, idle: string, working: string) =>
    busy === a ? working : status.data && !can(a) ? 'Not available here' : idle;

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Control Panel"
        description="Backup, restore, and migrate your books to another PC — plus update and folder tools."
        actions={
          <Button onClick={() => backupNow.mutate()} disabled={backupNow.isPending || !!busy}>
            Snapshot now
          </Button>
        }
      />

      {scriptsUnavailable ? (
        <Card className="border-amber-300/50 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30">
          <CardContent className="flex gap-3 pt-6 text-sm">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <strong>Launcher scripts not found.</strong> Update / Move ZIP / Restore ZIP need the
              downloaded installer <code>_system</code> scripts. You can still migrate with{' '}
              <strong>Export Backup JSON</strong> and <strong>Import Backup JSON</strong> below.
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="API" value={health.data?.ok ? 'Online' : '…'} />
        <Stat label="Platform" value={String(st.platform || '—')} />
        <Stat label="Port" value={String(st.port || '—')} />
        <Stat label="Data size" value={formatSize(st.dataSizeBytes)} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Migration &amp; backup
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <ActionCard
            icon={<Download className="h-5 w-5" />}
            title="Export Backup JSON"
            body="Download all invoices, clients, products, and settings as one JSON file. Use this to migrate to another PC or keep an offline copy."
            buttonLabel={busy === 'export-json' ? 'Exporting…' : 'Export Backup…'}
            disabled={!!busy}
            onClick={exportJson}
            primary
          />
          <ActionCard
            icon={<Upload className="h-5 w-5" />}
            title="Import Backup JSON"
            body="Restore or merge a previously exported JSON backup. Tick overwrite only if you want to replace matching records."
            buttonLabel={busy === 'import-json' ? 'Importing…' : 'Import Backup…'}
            disabled={!!busy}
            onClick={() => fileRef.current?.click()}
          >
            <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={overwriteImport}
                onChange={(e) => setOverwriteImport(e.target.checked)}
              />
              Overwrite existing records with same id
            </label>
          </ActionCard>
          <ActionCard
            icon={<Package className="h-5 w-5" />}
            title="Move to Another PC"
            body="Creates a migrate ZIP on your Desktop (installer scripts). Copy it to the new PC, install the app, then Restore."
            buttonLabel={label('move', 'Export for Move', 'Exporting…')}
            disabled={!!busy || !can('move')}
            onClick={() => run('move', () => api.control.launchScript('move'))}
          />
          <ActionCard
            icon={<Upload className="h-5 w-5" />}
            title="Restore Backup ZIP"
            body="Pick a previous FreeGSTBill backup ZIP. Current data is snapshotted first when scripts are available."
            buttonLabel={label('restore', 'Choose Backup ZIP', 'Restoring…')}
            disabled={!!busy || !can('restore')}
            onClick={() => run('restore', () => api.control.launchScript('restore'))}
          />
          <ActionCard
            icon={<Download className="h-5 w-5" />}
            title="ZIP Backup (Documents)"
            body="Zips your data folder into Documents → FreeGSTBill Backups with a timestamp."
            buttonLabel={label('backup', 'Create ZIP Backup', 'Backing up…')}
            disabled={!!busy || !can('backup')}
            onClick={() => run('backup', () => api.control.zipBackup())}
          />
          <ActionCard
            icon={<RefreshCw className="h-5 w-5" />}
            title="Update Software"
            body="Pull the latest release. Your data folder is snapshotted first and not overwritten by the update."
            buttonLabel={label('update', 'Update Now', 'Updating…')}
            disabled={!!busy || !can('update')}
            onClick={() => run('update', () => api.control.launchScript('update'))}
          />
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Folders &amp; server
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <ActionCard
            icon={<FolderOpen className="h-5 w-5" />}
            title="Open Data Folder"
            body="Opens the folder where bills, clients, products, and settings live as JSON files."
            buttonLabel="Open"
            disabled={!!busy}
            onClick={() => run('open-data-folder', () => api.control.openDataFolder())}
          />
          <ActionCard
            icon={<FolderOpen className="h-5 w-5" />}
            title="Open Backups Folder"
            body="Opens Documents → FreeGSTBill Backups where ZIP backups are stored."
            buttonLabel="Open"
            disabled={!!busy}
            onClick={() => run('open-backups-folder', () => api.control.openBackupsFolder())}
          />
          <ActionCard
            icon={<StopCircle className="h-5 w-5" />}
            title="Stop Server"
            body="Shuts down the local API. Re-open the app from the launcher afterwards."
            buttonLabel={label('stop', 'Stop Server', 'Stopping…')}
            disabled={!!busy || !can('stop')}
            onClick={() => run('stop', () => api.control.launchScript('stop'))}
            danger
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Daily snapshots (data/backups)</CardTitle>
          <Badge variant="secondary">
            <HardDrive className="mr-1 h-3.5 w-3.5" />
            Local
          </Badge>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2">Date / name</th>
                <th className="pb-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(Array.isArray(backups.data) ? backups.data : []).map((b, i) => {
                const name = backupLabel(b);
                return (
                  <tr key={i} className="border-t">
                    <td className="py-2 font-medium">{name}</td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!!busy}
                          onClick={() =>
                            run(`restore-${name}`, () => api.control.restoreDatedBackup(name))
                          }
                        >
                          Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!!busy}
                          onClick={() =>
                            run(`delete-${name}`, () => api.control.deleteDatedBackup(name))
                          }
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!(Array.isArray(backups.data) && backups.data.length) ? (
                <tr>
                  <td colSpan={2} className="py-6 text-center text-muted-foreground">
                    No daily snapshots yet. Click Snapshot now.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {lastResult ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {lastResult.ok === false ? (
                <AlertCircle className="h-4 w-4 text-destructive" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              Last action — {pretty(String(lastResult.action || ''))}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(lastResult, null, 2)}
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
          if (f) void importJsonFile(f);
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-xl font-semibold">{value}</CardContent>
    </Card>
  );
}

function ActionCard({
  icon,
  title,
  body,
  buttonLabel,
  onClick,
  disabled,
  primary,
  danger,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  buttonLabel: string;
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
          <span className="text-primary">{icon}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="flex-1 text-sm text-muted-foreground">{body}</p>
        {children}
        <Button
          className={cn(danger && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
          variant={primary ? 'default' : danger ? 'default' : 'outline'}
          disabled={disabled}
          onClick={onClick}
        >
          {buttonLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
