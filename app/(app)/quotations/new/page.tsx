'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { BillingForm } from '@/components/billing-form';

function NewQuotationInner() {
  const sp = useSearchParams();
  const customerId = sp.get('customerId') || undefined;
  return <BillingForm kind="quotation" initialCustomerId={customerId} />;
}

export default function NewQuotationPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <NewQuotationInner />
    </Suspense>
  );
}
