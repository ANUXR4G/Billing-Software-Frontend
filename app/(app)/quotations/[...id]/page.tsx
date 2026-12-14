'use client';

import { use, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { resolveRouteDocPath } from '@/lib/utils';
import { BillingForm } from '@/components/billing-form';

export default function QuotationDocPage({ params }: { params: Promise<{ id: string[] }> }) {
  const { id: segments } = use(params);
  const { id, isEdit } = resolveRouteDocPath(segments);
  const router = useRouter();

  useEffect(() => {
    if (!isEdit && id) {
      // View/print is a modal on the list page — not a separate route.
      router.replace(`/quotations?view=${encodeURIComponent(id)}`);
    }
  }, [id, isEdit, router]);

  if (isEdit) {
    return <BillingForm kind="quotation" documentId={id} />;
  }

  return <div className="text-sm text-muted-foreground">Opening quotation…</div>;
}
