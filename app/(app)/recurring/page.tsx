'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { inr, uid } from '@/lib/utils';
import { todayIso, addDaysIso } from '@shared/bill-number';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function RecurringPage() {
  const qc = useQueryClient();
  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const { data = [], isLoading } = useQuery({ queryKey: ['recurring'], queryFn: api.recurring.list });
  const [form, setForm] = useState({
    id: '',
    clientId: '',
    clientName: '',
    amount: 0,
    frequency: 'monthly',
    nextDate: addDaysIso(todayIso(), 30),
    active: true,
    note: '',
  });

  const rows = useMemo(() => data || [], [data]);

  const save = useMutation({
    mutationFn: () => {
      const customer = (customers.data || []).find((c) => c.id === form.clientId);
      if (!customer && !form.clientName.trim()) throw new Error('Select a customer');
      return api.recurring.save({
        id: form.id || uid('rec'),
        clientId: form.clientId || customer?.id,
        clientName: customer?.name || form.clientName,
        amount: Number(form.amount) || 0,
        frequency: form.frequency,
        nextDate: form.nextDate,
        active: form.active,
        note: form.note,
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['recurring'] });
      toast.success('Recurring schedule saved');
      setForm({ id: '', clientId: '', clientName: '', amount: 0, frequency: 'monthly', nextDate: addDaysIso(todayIso(), 30), active: true, note: '' });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const generate = useMutation({
    mutationFn: (id: string) => api.recurring.generate(id),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['invoices'] });
      await qc.invalidateQueries({ queryKey: ['recurring'] });
      toast.success(`Generated ${res?.invoiceNumber || 'invoice'}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.recurring.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['recurring'] });
      toast.success('Removed');
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Recurring" description="Auto-generate invoices on a schedule." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Schedule</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Customer</Label>
              <select
                className={nativeSelectClassName}
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Choose…</option>
                {(customers.data || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5"><Label>Amount</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} /></div>
            <div className="space-y-1.5">
              <Label>Frequency</Label>
              <select className={nativeSelectClassName} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="space-y-1.5"><Label>Next date</Label><Input type="date" value={form.nextDate} onChange={(e) => setForm({ ...form, nextDate: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Note</Label><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save schedule</Button>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Active schedules</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? <div className="text-sm text-muted-foreground">Loading…</div> : rows.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Customer</th><th className="pb-2">Amount</th><th className="pb-2">Freq</th><th className="pb-2">Next</th><th className="pb-2">Status</th><th className="pb-2" /></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={String(r.id)} className="border-t">
                      <td className="py-2 font-medium">{String(r.clientName || '')}</td>
                      <td className="py-2">{inr(Number(r.amount || 0))}</td>
                      <td className="py-2 capitalize">{String(r.frequency || '')}</td>
                      <td className="py-2">{String(r.nextDate || '').slice(0, 10)}</td>
                      <td className="py-2"><Badge variant={r.active === false ? 'secondary' : 'success'}>{r.active === false ? 'Paused' : 'Active'}</Badge></td>
                      <td className="py-2 text-right space-x-1">
                        <Button size="sm" onClick={() => generate.mutate(String(r.id))}>Generate</Button>
                        <Button size="sm" variant="destructive" onClick={() => del.mutate(String(r.id))}>Delete</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState title="No recurring invoices" description="Schedule retainers, rentals or subscriptions." />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
