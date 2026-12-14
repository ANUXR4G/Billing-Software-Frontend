'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/lib/admin-auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function AdminDashboardPage() {
  const overview = useQuery({
    queryKey: ['admin-overview'],
    queryFn: adminApi.overview,
  });

  const counts = overview.data?.counts;

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Admin dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          System overview for this local GST Billing install.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Invoices / bills" value={counts?.bills} />
        <Stat title="Unpaid bills" value={counts?.unpaidBills} />
        <Stat title="Customers" value={counts?.clients} />
        <Stat title="Products" value={counts?.products} />
        <Stat title="Expenses" value={counts?.expenses} />
        <Stat title="Purchases" value={counts?.purchases} />
        <Stat title="Receipts" value={counts?.receipts} />
        <Stat title="Recurring" value={counts?.recurring} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Business profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Name" value={overview.data?.business.name || '—'} />
            <Row label="GSTIN" value={overview.data?.business.gstin || '—'} />
            <Row label="State" value={overview.data?.business.state || '—'} />
            <Button asChild size="sm" variant="outline" className="mt-3">
              <Link href="/admin/directory">View all businesses &amp; customers</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Admin account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Admin ID" value={overview.data?.admin.username || '—'} />
            <p className="pt-1 text-muted-foreground">
              System operator only — not linked to any business, customer, or workspace user.
              Use <strong>Users &amp; Plans</strong> to create billed accounts separately.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button asChild size="sm" className="bg-amber-500 text-slate-950 hover:bg-amber-400">
                <Link href="/admin/controls">System controls</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/users">Manage users</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/security">Security</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ title, value }: { title: string; value?: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold">
          {typeof value === 'number' ? value : '—'}
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
