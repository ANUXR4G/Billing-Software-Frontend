'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { todayIso } from '@shared/bill-number';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Row = {
  id: string;
  voucher: string;
  number: string;
  party: string;
  particulars: string;
  debit: number;
  credit: number;
  href?: string;
};

function dayOf(value: unknown) {
  return String(value || '').slice(0, 10);
}

function shiftDay(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return todayIso();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function DayBookPage() {
  const [date, setDate] = useState(todayIso());
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const receipts = useQuery({ queryKey: ['receipts'], queryFn: api.receipts.list });
  const expenses = useQuery({ queryKey: ['expenses'], queryFn: api.expenses.list });
  const purchases = useQuery({ queryKey: ['purchases'], queryFn: api.purchases.list });
  const notes = useQuery({ queryKey: ['notes'], queryFn: api.notes.list });

  const loading =
    invoices.isLoading || receipts.isLoading || expenses.isLoading || purchases.isLoading || notes.isLoading;

  const rows = useMemo(() => {
    const out: Row[] = [];

    for (const inv of invoices.data || []) {
      if (dayOf(inv.createdAt) !== date) continue;
      out.push({
        id: `inv-${inv.id}`,
        voucher: 'Sales',
        number: inv.billNumber,
        party: inv.customerName,
        particulars: `Tax invoice · ${
          inv.paymentState === 'paid' ? 'paid' : inv.paymentState === 'partial' ? `part paid, ${inr(inv.balanceDue)} due` : 'unpaid'
        }`,
        debit: 0,
        credit: inv.total || 0,
        href: `/history?view=${encodeURIComponent(inv.id)}`,
      });
    }

    for (const r of receipts.data || []) {
      if (dayOf(r.date) !== date) continue;
      out.push({
        id: `rcp-${String(r.id)}`,
        voucher: 'Receipt',
        number: String(r.receiptNo || ''),
        party: String(r.clientName || ''),
        particulars: [r.paymentMode, r.againstInvoice ? `against ${r.againstInvoice}` : '']
          .filter(Boolean)
          .join(' · '),
        debit: Number(r.amount || 0),
        credit: 0,
        href: `/receipts?q=${encodeURIComponent(String(r.receiptNo || ''))}`,
      });
    }

    for (const e of expenses.data || []) {
      if (dayOf(e.date) !== date) continue;
      out.push({
        id: `exp-${String(e.id)}`,
        voucher: 'Expense',
        number: '',
        party: String(e.vendorName || ''),
        particulars: `${e.category || 'Expense'} · ${e.description || ''}`.trim(),
        debit: Number(e.amount || 0),
        credit: 0,
        href: '/expenses',
      });
    }

    for (const p of purchases.data || []) {
      if (dayOf(p.date) !== date) continue;
      const totals = (p.totals as { total?: number; taxable?: number; tax?: number }) || {};
      const amount = Number(totals.total ?? (Number(p.amount || 0) + Number(p.tax || 0)));
      out.push({
        id: `pur-${String(p.id)}`,
        voucher: 'Purchase',
        number: String(p.invoiceNumber || ''),
        party: String(p.supplierName || ''),
        particulars: String(p.paymentStatus || 'Purchase'),
        debit: amount,
        credit: 0,
        href: '/purchases',
      });
    }

    for (const n of notes.data || []) {
      if (dayOf(n.date) !== date) continue;
      const debit = String(n.kind) === 'debit';
      out.push({
        id: `note-${String(n.id)}`,
        voucher: debit ? 'Debit note' : 'Credit note',
        number: String(n.noteNumber || ''),
        party: String(n.partyName || ''),
        particulars: [n.reason, n.againstInvoice ? `against ${n.againstInvoice}` : ''].filter(Boolean).join(' · '),
        debit: debit ? 0 : Number(n.total || 0),
        credit: debit ? Number(n.total || 0) : 0,
        href: '/notes',
      });
    }

    const order = ['Sales', 'Credit note', 'Debit note', 'Receipt', 'Purchase', 'Expense'];
    return out.sort((a, b) => order.indexOf(a.voucher) - order.indexOf(b.voucher) || a.number.localeCompare(b.number));
  }, [date, invoices.data, receipts.data, expenses.data, purchases.data, notes.data]);

  const debit = rows.reduce((s, r) => s + r.debit, 0);
  const credit = rows.reduce((s, r) => s + r.credit, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Day Book"
        description="Every sale, note, receipt, purchase and expense posted on this date."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setDate((d) => shiftDay(d, -1))}>
              Previous
            </Button>
            <Input className="w-40" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Button variant="outline" onClick={() => setDate(todayIso())}>
              Today
            </Button>
            <Button variant="outline" onClick={() => setDate((d) => shiftDay(d, 1))}>
              Next
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-surface-card p-4">
          <div className="text-xs font-semibold uppercase tracking-[1.5px] text-muted-foreground">Vouchers</div>
          <div className="font-display mt-2 text-2xl text-ink">{rows.length}</div>
        </div>
        <div className="rounded-xl bg-peach p-4 text-ink">
          <div className="text-xs font-semibold uppercase tracking-[1.5px] opacity-70">Debit</div>
          <div className="font-display mt-2 text-2xl">{inr(debit)}</div>
        </div>
        <div className="rounded-xl bg-teal p-4 text-white">
          <div className="text-xs font-semibold uppercase tracking-[1.5px] text-white/70">Credit</div>
          <div className="font-display mt-2 text-2xl text-white">{inr(credit)}</div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-sm text-muted-foreground">Loading day book…</div>
          ) : rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Voucher</th>
                    <th className="pb-2">Number</th>
                    <th className="pb-2">Party</th>
                    <th className="pb-2">Particulars</th>
                    <th className="pb-2 text-right">Debit</th>
                    <th className="pb-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="py-2 font-medium">{r.voucher}</td>
                      <td className="py-2">
                        {r.href ? (
                          <Link className="underline" href={r.href}>
                            {r.number || 'Open'}
                          </Link>
                        ) : (
                          r.number || '—'
                        )}
                      </td>
                      <td className="py-2">{r.party || '—'}</td>
                      <td className="py-2 text-muted-foreground">{r.particulars}</td>
                      <td className="py-2 text-right tabular-nums">{r.debit ? inr(r.debit) : '—'}</td>
                      <td className="py-2 text-right tabular-nums">{r.credit ? inr(r.credit) : '—'}</td>
                    </tr>
                  ))}
                  <tr className="border-t font-semibold text-ink">
                    <td className="py-3" colSpan={4}>
                      Day total
                    </td>
                    <td className="py-3 text-right tabular-nums">{inr(debit)}</td>
                    <td className="py-3 text-right tabular-nums">{inr(credit)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Sales and debit notes sit in Credit. Receipts, purchases, expenses and credit notes sit in Debit.
              </p>
            </div>
          ) : (
            <EmptyState
              title="Nothing posted this day"
              description="Invoices, credit and debit notes, receipts, purchases and expenses for this date will appear here."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
