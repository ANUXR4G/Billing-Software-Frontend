'use client';

import { useQuery } from '@tanstack/react-query';
import { DashboardAnalytics } from '@/components/dashboard-analytics';
import { api } from '@/lib/api';

export default function DashboardPage() {
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const me = useQuery({ queryKey: ['auth-me'], queryFn: api.auth.me });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });

  if (invoices.isLoading || customers.isLoading) {
    return (
      <div className="rounded-xl border border-border bg-surface-card px-6 py-10 text-body-sm text-muted-foreground">
        Loading dashboard…
      </div>
    );
  }

  // Prefer the business profile name (e.g. Pixxen Lab) over a personal/session label.
  const companyName = String(settings.data?.shopName || '').trim();
  const personName = String(me.data?.name || '').trim();
  const greetingName = companyName || personName || undefined;

  return (
    <DashboardAnalytics
      invoices={invoices.data || []}
      customers={customers.data || []}
      greetingName={greetingName}
    />
  );
}
