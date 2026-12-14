'use client';

import { use, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { resolveRouteDocPath } from '@/lib/utils';
import { BillingForm } from '@/components/billing-form';

export default function InvoiceDocPage({ params }: { params: Promise<{ id: string[] }> }) {
  const { id: segments } = use(params);
  const { id, isEdit } = resolveRouteDocPath(segments);
  const router = useRouter();

  useEffect(() => {
    if (!isEdit && id) {
      // View/print is a modal on Invoice History — not a separate route.
      router.replace(`/history?view=${encodeURIComponent(id)}`);
    }
  }, [id, isEdit, router]);

  if (isEdit) {
    return <BillingForm kind="invoice" documentId={id} />;
  }

  return <div className="text-sm text-muted-foreground">Opening invoice…</div>;
}
