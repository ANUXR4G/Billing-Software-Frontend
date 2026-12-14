'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Invoice } from '@shared/schema';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PaymentBadge } from '@/components/payment-badge';
import { RecordPaymentDialog } from '@/components/record-payment-dialog';

type Rec = Record<string, unknown>;

/** Everything that changes what a customer owes on this one invoice, in one place. */
export function InvoiceLedgerPanel({ invoice }: { invoice: Invoice }) {
  const [paying, setPaying] = useState(false);
  const receipts = useQuery({ queryKey: ['receipts'], queryFn: api.receipts.list });
  const notes = useQuery({ queryKey: ['notes'], queryFn: api.notes.list });

  const mine = (r: Rec) =>
    String(r.invoiceId || '') ? String(r.invoiceId) === invoice.id : String(r.againstInvoice || '') === invoice.billNumber;
  const myReceipts = useMemo(
    () => (receipts.data || []).filter(mine).sort((a, b) => String(b.date).localeCompare(String(a.date))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [receipts.data, invoice.id, invoice.billNumber],
  );
  const myNotes = useMemo(
    () => (notes.data || []).filter(mine).sort((a, b) => String(b.date).localeCompare(String(a.date))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes.data, invoice.id, invoice.billNumber],
  );

  const noteLink = (kind: 'credit' | 'debit') =>
    `/notes?invoice=${encodeURIComponent(invoice.billNumber)}&kind=${kind}`;

  const figures: { label: string; value: string; strong?: boolean }[] = [
    { label: 'Invoice total', value: inr(invoice.total) },
    ...(invoice.creditNoteTotal ? [{ label: 'Credit notes', value: `− ${inr(invoice.creditNoteTotal)}` }] : []),
    ...(invoice.debitNoteTotal ? [{ label: 'Debit notes', value: `+ ${inr(invoice.debitNoteTotal)}` }] : []),
    { label: 'Received', value: inr(invoice.amountPaid) },
    { label: 'Balance due', value: inr(invoice.balanceDue), strong: true },
  ];

  return (
    <Card className="no-print">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CardTitle className="text-base">Payments &amp; adjustments</CardTitle>
          <PaymentBadge invoice={invoice} showBalance={false} />
        </div>
        <div className="flex flex-wrap gap-2">
          {invoice.balanceDue > 0.005 ? <Button onClick={() => setPaying(true)}>Record payment</Button> : null}
          <Button asChild variant="outline">
            <Link href={noteLink('credit')}>Issue credit note</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={noteLink('debit')}>Issue debit note</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {figures.map((f) => (
            <div key={f.label} className="rounded-lg border bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">{f.label}</div>
              <div className={`mt-1 ${f.strong ? 'text-lg font-bold' : 'text-base font-semibold'}`}>{f.value}</div>
            </div>
          ))}
        </div>
        {invoice.overpaid > 0.005 ? (
          <p className="text-sm text-amber-700">
            Received {inr(invoice.overpaid)} more than this invoice needs. Treat it as an advance or refund it.
          </p>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-sm font-medium">
              <span>Receipts ({myReceipts.length})</span>
              <Link className="text-xs text-muted-foreground hover:underline" href={`/receipts?q=${encodeURIComponent(invoice.billNumber)}`}>
                Open receipts
              </Link>
            </div>
            {myReceipts.length ? (
              <table className="w-full text-sm">
                <tbody>
                  {myReceipts.map((r) => (
                    <tr key={String(r.id)} className="border-t">
                      <td className="py-1.5">{String(r.date || '').slice(0, 10)}</td>
                      <td className="py-1.5 text-muted-foreground">{r.auto ? 'Marked paid' : String(r.paymentMode || '')}</td>
                      <td className="py-1.5 text-right font-medium">{inr(Number(r.amount) || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-muted-foreground">No payment recorded yet.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-sm font-medium">
              <span>Credit / debit notes ({myNotes.length})</span>
              <Link className="text-xs text-muted-foreground hover:underline" href="/notes">
                Open notes
              </Link>
            </div>
            {myNotes.length ? (
              <table className="w-full text-sm">
                <tbody>
                  {myNotes.map((n) => (
                    <tr key={String(n.id)} className="border-t">
                      <td className="py-1.5">{String(n.date || '').slice(0, 10)}</td>
                      <td className="py-1.5 text-muted-foreground">
                        {n.kind === 'debit' ? 'Debit' : 'Credit'} · {String(n.noteNumber || '')}
                      </td>
                      <td className="py-1.5 text-right font-medium">
                        {n.kind === 'debit' ? '+' : '−'} {inr(Number(n.total) || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-muted-foreground">No credit or debit notes on this invoice.</p>
            )}
          </div>
        </div>
      </CardContent>
      <RecordPaymentDialog open={paying} onOpenChange={setPaying} invoice={invoice} />
    </Card>
  );
}
