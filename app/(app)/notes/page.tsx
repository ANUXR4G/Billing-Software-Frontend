'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { inr, uid } from '@/lib/utils';
import { todayIso } from '@shared/bill-number';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { NotesHistory, type NoteRecord } from '@/components/notes-history';
import { refreshLedger } from '@/components/record-payment-dialog';

const GST_RATES = [0, 5, 12, 18, 28];
const CREDIT_REASONS = ['Sales return', 'Post-sale discount', 'Deficiency in service', 'Rate difference', 'Other'];
const DEBIT_REASONS = ['Underbilled', 'Additional charges', 'Price revision', 'Rate difference', 'Other'];

type Kind = 'credit' | 'debit';

const blank = () => ({
  id: '',
  kind: 'credit' as Kind,
  date: todayIso(),
  noteNumber: '',
  partyName: '',
  partyGstin: '',
  againstInvoice: '',
  againstInvoiceDate: '',
  reason: CREDIT_REASONS[0],
  taxable: 0,
  gstRate: 18,
  note: '',
});

export default function NotesPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['notes'], queryFn: api.notes.list });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [form, setForm] = useState(blank);

  const gstAmount = Math.round(((Number(form.taxable) || 0) * (Number(form.gstRate) || 0)) / 100 * 100) / 100;
  const total = Math.round(((Number(form.taxable) || 0) + gstAmount) * 100) / 100;
  const reasons = form.kind === 'debit' ? DEBIT_REASONS : CREDIT_REASONS;

  const recent = useMemo(
    () =>
      [...(data || [])]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, 5),
    [data],
  );

  const startEdit = (n: NoteRecord) => {
    setForm({
      id: String(n.id || ''),
      kind: n.kind === 'debit' ? 'debit' : 'credit',
      date: String(n.date || '').slice(0, 10) || todayIso(),
      noteNumber: String(n.noteNumber || ''),
      partyName: String(n.partyName || ''),
      partyGstin: String(n.partyGstin || ''),
      againstInvoice: String(n.againstInvoice || ''),
      againstInvoiceDate: String(n.againstInvoiceDate || ''),
      reason: String(n.reason || ''),
      taxable: Number(n.taxable || 0),
      gstRate: Number(n.gstRate || 0),
      note: String(n.note || ''),
    });
    setTab('new');
  };

  const save = useMutation({
    mutationFn: () => {
      if (!form.partyName.trim()) throw new Error('Party name required');
      if (!form.taxable) throw new Error('Taxable amount required');
      const prefix = form.kind === 'debit' ? 'DN' : 'CN';
      return api.notes.save({
        id: form.id || uid('note'),
        kind: form.kind,
        date: form.date,
        noteNumber: form.noteNumber.trim() || `${prefix}-${Date.now().toString().slice(-6)}`,
        partyName: form.partyName.trim(),
        partyGstin: form.partyGstin.trim().toUpperCase(),
        againstInvoice: form.againstInvoice,
        againstInvoiceDate: form.againstInvoiceDate,
        reason: form.reason,
        taxable: Number(form.taxable) || 0,
        gstRate: Number(form.gstRate) || 0,
        gstAmount,
        total,
        note: form.note,
      });
    },
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success(
        form.againstInvoice
          ? `${form.kind === 'debit' ? 'Debit' : 'Credit'} note saved and ${form.againstInvoice} balance updated`
          : form.kind === 'debit'
            ? 'Debit note saved'
            : 'Credit note saved',
      );
      setForm(blank());
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.notes.remove(id),
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success('Note deleted and invoice balance updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Deep link from an invoice: /notes?invoice=INV-001&kind=credit
  const [pendingInvoice, setPendingInvoice] = useState('');
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const kind = p.get('kind') === 'debit' ? 'debit' : 'credit';
    if (p.get('invoice')) {
      setPendingInvoice(p.get('invoice') || '');
      setForm((f) => ({ ...f, kind, reason: (kind === 'debit' ? DEBIT_REASONS : CREDIT_REASONS)[0] }));
    }
  }, []);
  useEffect(() => {
    const list = invoices.data || [];
    if (!pendingInvoice || !list.length) return;
    const inv = list.find((i) => i.billNumber === pendingInvoice);
    if (inv) {
      setForm((f) => ({
        ...f,
        againstInvoice: inv.billNumber,
        againstInvoiceDate: String(inv.createdAt).slice(0, 10),
        partyName: inv.customerName,
        partyGstin: inv.customerGstin,
        taxable: inv.subtotal - inv.discount || f.taxable,
      }));
    }
    setPendingInvoice('');
  }, [pendingInvoice, invoices.data]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Credit / Debit Notes"
        description="Issue a credit note to reduce a sale, or a debit note to charge more against an earlier invoice."
      />
      <div className="inline-flex gap-1 rounded-full border border-border bg-surface-card p-1 text-[14px]">
        {(
          [
            { id: 'new', label: form.id ? 'Edit note' : 'New note' },
            { id: 'history', label: `History (${data.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-5 py-2 font-semibold transition ${
              tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'history' ? (
        <NotesHistory
          notes={data}
          loading={isLoading}
          onEdit={startEdit}
          onDelete={(id) => del.mutate(id)}
          onCreate={() => setTab('new')}
        />
      ) : (
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{form.id ? 'Edit note' : 'New note'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(['credit', 'debit'] as Kind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`h-11 rounded-md border text-sm font-semibold capitalize ${
                    form.kind === k ? 'border-ink bg-ink text-white' : 'border-border bg-canvas text-ink'
                  }`}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      kind: k,
                      reason: (k === 'debit' ? DEBIT_REASONS : CREDIT_REASONS)[0],
                    }))
                  }
                >
                  {k} note
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Note number</Label>
              <Input
                value={form.noteNumber}
                onChange={(e) => setForm({ ...form, noteNumber: e.target.value })}
                placeholder={form.kind === 'debit' ? 'DN-… auto if blank' : 'CN-… auto if blank'}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Against invoice</Label>
              <select
                className={nativeSelectClassName}
                value={form.againstInvoice}
                onChange={(e) => {
                  const inv = (invoices.data || []).find((i) => i.billNumber === e.target.value);
                  setForm({
                    ...form,
                    againstInvoice: e.target.value,
                    againstInvoiceDate: inv ? String(inv.createdAt).slice(0, 10) : form.againstInvoiceDate,
                    partyName: inv?.customerName || form.partyName,
                    partyGstin: inv?.customerGstin || form.partyGstin,
                    taxable: inv ? inv.subtotal - inv.discount : form.taxable,
                  });
                }}
              >
                <option value="">Optional…</option>
                {(invoices.data || []).map((i) => (
                  <option key={i.id} value={i.billNumber}>
                    {i.billNumber} · {i.customerName} · {inr(i.total)}
                    {i.balanceDue > 0 ? ` (${inr(i.balanceDue)} due)` : ' (paid)'}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Party</Label>
              <Input value={form.partyName} onChange={(e) => setForm({ ...form, partyName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>GSTIN</Label>
              <Input
                value={form.partyGstin}
                onChange={(e) => setForm({ ...form, partyGstin: e.target.value.toUpperCase() })}
                placeholder="Blank if unregistered"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <select
                className={nativeSelectClassName}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              >
                {reasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1.5">
                <Label>Taxable</Label>
                <Input type="number" min={0} value={form.taxable} onChange={(e) => setForm({ ...form, taxable: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>GST %</Label>
                <select
                  className={nativeSelectClassName}
                  value={form.gstRate}
                  onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                >
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="rounded-lg bg-surface-card px-3 py-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>GST</span>
                <span>{inr(gstAmount)}</span>
              </div>
              <div className="mt-1 flex justify-between font-semibold text-ink">
                <span>Total</span>
                <span>{inr(total)}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                {form.id ? 'Update' : 'Save note'}
              </Button>
              {form.id ? (
                <Button variant="outline" onClick={() => setForm(blank())}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent notes</CardTitle>
              <p className="mt-1 text-[13px] text-muted-foreground">Latest 5 of {data.length}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTab('history')}>
              View full history
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading…</div>
            ) : recent.length ? (
              <div className="divide-y divide-border">
                {recent.map((n) => {
                  const isDebit = n.kind === 'debit';
                  return (
                    <button
                      key={String(n.id)}
                      type="button"
                      onClick={() => startEdit(n)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-surface-soft"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">
                          {String(n.noteNumber || '')} · {String(n.partyName || '')}
                        </div>
                        <div className="text-[13px] text-muted-foreground">
                          {String(n.date || '').slice(0, 10)} · {isDebit ? 'Debit' : 'Credit'} note
                          {n.againstInvoice ? ` · ${String(n.againstInvoice)}` : ''}
                        </div>
                      </div>
                      <div className="shrink-0 font-semibold tabular-nums text-ink">
                        {isDebit ? '+' : '−'}
                        {inr(Number(n.total || 0))}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="No notes yet" description="Credit notes reduce a sale. Debit notes add a charge." />
            )}
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
}
