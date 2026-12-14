'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { BillingForm } from '@/components/billing-form';

function NewInvoiceInner() {
  const sp = useSearchParams();
  const quotation = sp.get('quotation') || undefined;
  const customerId = sp.get('customerId') || undefined;
  return <BillingForm kind="invoice" quotationId={quotation} initialCustomerId={customerId} />;
}

export default function NewInvoicePage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <NewInvoiceInner />
    </Suspense>
  );
}
