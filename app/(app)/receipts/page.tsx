'use client';

import Link from 'next/link';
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
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PAYMENT_MODES, refreshLedger } from '@/components/record-payment-dialog';

const blankForm = () => ({
  date: todayIso(),
  receiptNo: '',
  clientName: '',
  amount: '',
  paymentMode: 'UPI',
  againstInvoice: '',
  note: '',
});

export default function ReceiptsPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['receipts'], queryFn: api.receipts.list });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(blankForm());

  const invList = useMemo(() => invoices.data || [], [invoices.data]);
  const byId = useMemo(() => new Map(invList.map((i) => [i.id, i])), [invList]);
  const byBill = useMemo(() => new Map(invList.map((i) => [i.billNumber, i])), [invList]);
  const selected = byBill.get(form.againstInvoice);
  // Anything not fully paid can take a receipt (partly paid invoices too).
  const openInvoices = invList.filter((i) => i.balanceDue > 0.005 || i.billNumber === form.againstInvoice);

  const pickInvoice = (bill: string, invs = invList) => {
    const inv = invs.find((i) => i.billNumber === bill);
    setForm((f) => ({
      ...f,
      againstInvoice: bill,
      clientName: inv?.customerName || f.clientName,
      amount: inv && inv.balanceDue > 0 ? String(inv.balanceDue) : f.amount,
    }));
  };

  // Deep links: /receipts?invoice=INV-001 preselects it, /receipts?q=... filters the list.
  const [pendingInvoice, setPendingInvoice] = useState('');
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('q')) setSearch(p.get('q') || '');
    if (p.get('invoice')) setPendingInvoice(p.get('invoice') || '');
  }, []);
  useEffect(() => {
    if (pendingInvoice && invList.length) {
      pickInvoice(pendingInvoice, invList);
      setPendingInvoice('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInvoice, invList]);

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (data || []).filter((r) =>
      `${r.clientName || ''} ${r.receiptNo || ''} ${r.againstInvoice || ''}`.toLowerCase().includes(q),
    );
  }, [data, search]);
  const shownTotal = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const amount = Number(form.amount);
  const over = selected ? Math.max(0, Math.round((amount - selected.balanceDue) * 100) / 100) : 0;

  const save = useMutation({
    mutationFn: () => {
      if (!form.clientName.trim()) throw new Error('Customer is required');
      if (!(amount > 0)) throw new Error('Enter an amount greater than 0');
      return api.receipts.save({
        id: uid('rcp'),
        date: form.date,
        receiptNo: form.receiptNo || `RCP-${Date.now().toString().slice(-6)}`,
        clientName: form.clientName.trim(),
        amount,
        paymentMode: form.paymentMode,
        againstInvoice: form.againstInvoice,
        invoiceId: selected?.id || '',
        note: form.note,
      });
    },
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success(
        selected
          ? over > 0
            ? `Receipt saved. ${inr(over)} above the balance is kept as advance`
            : 'Receipt saved and invoice updated'
          : 'Receipt saved',
      );
      setForm(blankForm());
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.receipts.remove(id),
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success('Receipt deleted and invoice balance updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Receipts"
        description="Money received from customers. Receipts against an invoice update its balance, the dashboard and reports automatically."
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">New receipt</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Against invoice</Label>
              <select
                className={nativeSelectClassName}
                value={form.againstInvoice}
                onChange={(e) => pickInvoice(e.target.value)}
              >
                <option value="">None (advance / unlinked)</option>
                {openInvoices.map((i) => (
                  <option key={i.id} value={i.billNumber}>
                    {i.billNumber} · {i.customerName} · {i.balanceDue > 0 ? `${inr(i.balanceDue)} due` : 'paid'}
                  </option>
                ))}
              </select>
              {selected ? (
                <p className="text-xs text-muted-foreground">
                  Invoice {inr(selected.total)}
                  {selected.creditNoteTotal ? ` − ${inr(selected.creditNoteTotal)} credit notes` : ''}
                  {selected.debitNoteTotal ? ` + ${inr(selected.debitNoteTotal)} debit notes` : ''} · received{' '}
                  {inr(selected.amountPaid)} · balance {inr(selected.balanceDue)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Pick an invoice so its balance updates. Without one, this receipt is not tied to any invoice.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Customer</Label>
              <Input value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
            </div>
            {over > 0 ? (
              <p className="text-xs font-medium text-amber-700">
                {inr(over)} more than the balance. The extra is kept as an advance on this invoice.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label>Receipt no.</Label>
              <Input
                value={form.receiptNo}
                onChange={(e) => setForm({ ...form, receiptNo: e.target.value })}
                placeholder="Auto if blank"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <select
                className={nativeSelectClassName}
                value={form.paymentMode}
                onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Note</Label>
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Optional (cheque no., UTR…)"
              />
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              Save receipt
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Payments received</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                {rows.length} receipt{rows.length === 1 ? '' : 's'} · {inr(shownTotal)}
              </p>
            </div>
            <Input className="w-52" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading…</div>
            ) : rows.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Receipt</th>
                    <th className="pb-2">Customer</th>
                    <th className="pb-2">Against invoice</th>
                    <th className="pb-2 text-right">Amount</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const inv = byId.get(String(r.invoiceId || '')) || byBill.get(String(r.againstInvoice || ''));
                    return (
                      <tr key={String(r.id)} className="border-t">
                        <td className="py-2">{String(r.date || '').slice(0, 10)}</td>
                        <td className="py-2 font-medium">
                          {String(r.receiptNo || '')}
                          <div className="text-xs font-normal text-muted-foreground">
                            {r.auto ? 'Marked paid' : String(r.paymentMode || '')}
                            {r.note && !r.auto ? ` · ${String(r.note)}` : ''}
                          </div>
                        </td>
                        <td className="py-2">{String(r.clientName || '')}</td>
                        <td className="py-2">
                          {inv ? (
                            <div className="flex flex-col items-start gap-0.5">
                              <Link className="font-medium hover:underline" href={`/history?view=${encodeURIComponent(inv.id)}`}>
                                {inv.billNumber}
                              </Link>
                              {inv.paymentState === 'paid' ? (
                                <Badge variant="success">Paid</Badge>
                              ) : (
                                <Badge variant="warning">{inr(inv.balanceDue)} due</Badge>
                              )}
                            </div>
                          ) : r.againstInvoice ? (
                            <span className="text-muted-foreground" title="That invoice no longer exists">
                              {String(r.againstInvoice)} (missing)
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Not linked</span>
                          )}
                        </td>
                        <td className="py-2 text-right">{inr(Number(r.amount || 0))}</td>
                        <td className="py-2 text-right">
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              const msg = inv
                                ? `Delete receipt ${r.receiptNo}? ${inr(Number(r.amount || 0))} will be added back to ${inv.billNumber}'s balance.`
                                : `Delete receipt ${r.receiptNo}?`;
                              if (confirm(msg)) del.mutate(String(r.id));
                            }}
                          >
                            Delete
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <EmptyState title="No receipts" description="Log UPI, cash and bank collections here." />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
