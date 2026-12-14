'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Invoice } from '@shared/schema';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const PAYMENT_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card', 'Other'];

/** Everything that shows invoice money must refresh after a receipt or note changes. */
export async function refreshLedger(qc: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['invoices'] }),
    qc.invalidateQueries({ queryKey: ['invoice'] }),
    qc.invalidateQueries({ queryKey: ['receipts'] }),
    qc.invalidateQueries({ queryKey: ['notes'] }),
  ]);
}

/**
 * Record money received against one invoice. Creates a receipt linked to the invoice, so the
 * invoice balance, Receipts page, Day Book and Reports all update together.
 */
export function RecordPaymentDialog({
  open,
  onOpenChange,
  invoice,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoice: Invoice | null;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-lg">
          {/* Mounted only while open, so every opening starts from a fresh form. */}
          {invoice ? <PaymentForm invoice={invoice} onClose={() => onOpenChange(false)} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PaymentForm({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(invoice.balanceDue > 0 ? String(invoice.balanceDue) : '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState(PAYMENT_MODES[0]);
  const [note, setNote] = useState('');

  const value = Number(amount);
  const over = Math.max(0, Math.round((value - invoice.balanceDue) * 100) / 100);

  const save = useMutation({
    mutationFn: () => {
      if (!(value > 0)) throw new Error('Enter an amount greater than 0');
      return api.invoices.recordPayment(invoice, { amount: value, date, paymentMode: mode, note: note.trim() });
    },
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success(over > 0 ? 'Payment recorded (above the balance, kept as advance)' : 'Payment recorded');
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Dialog.Title className="text-lg font-semibold">Record payment</Dialog.Title>
      <p className="mt-1 text-sm text-muted-foreground">
        {invoice.billNumber} · {invoice.customerName}
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border bg-muted/40 p-3 text-center text-xs">
        <div>
          <div className="text-muted-foreground">Invoice</div>
          <div className="mt-0.5 text-sm font-semibold">{inr(invoice.total)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Received</div>
          <div className="mt-0.5 text-sm font-semibold">{inr(invoice.amountPaid)}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Balance</div>
          <div className="mt-0.5 text-sm font-semibold">{inr(invoice.balanceDue)}</div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Amount received (₹)</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        {over > 0 ? (
          <p className="text-xs font-medium text-amber-700">
            This is {inr(over)} more than the balance. The extra is kept as an advance on this invoice.
          </p>
        ) : null}
        <div className="space-y-1.5">
          <Label>Payment mode</Label>
          <select
            className={nativeSelectClassName}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {PAYMENT_MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>Note</Label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional (cheque no., UTR…)" />
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!(value > 0) || save.isPending} onClick={() => save.mutate()}>
          Save payment
        </Button>
      </div>
    </>
  );
}
