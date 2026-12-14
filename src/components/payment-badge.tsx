import type { Invoice } from '@shared/schema';
import { inr } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type Ledger = Pick<Invoice, 'paymentState' | 'balanceDue' | 'overpaid'>;

/** Paid / Partly paid / Unpaid, the same everywhere an invoice is listed. */
export function PaymentBadge({ invoice, showBalance = true }: { invoice: Ledger; showBalance?: boolean }) {
  if (invoice.paymentState === 'paid') {
    return (
      <div className="flex flex-col items-start gap-0.5">
        <Badge variant="success">Paid</Badge>
        {showBalance && invoice.overpaid > 0.005 ? (
          <span className="text-xs text-muted-foreground">Advance {inr(invoice.overpaid)}</span>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-0.5">
      <Badge variant="warning">{invoice.paymentState === 'partial' ? 'Partly paid' : 'Unpaid'}</Badge>
      {showBalance ? <span className="text-xs text-muted-foreground">{inr(invoice.balanceDue)} due</span> : null}
    </div>
  );
}

export const PAYMENT_STATE_LABEL: Record<Invoice['paymentState'], string> = {
  paid: 'Paid',
  partial: 'Partly paid',
  unpaid: 'Unpaid',
};
