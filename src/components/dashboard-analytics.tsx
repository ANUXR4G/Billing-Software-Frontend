'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, FilePlus2, ReceiptText } from 'lucide-react';
import type { Customer, Invoice } from '@shared/schema';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { inr } from '@/lib/utils';
import { cn } from '@/lib/utils';

const SPLIT_COLORS = ['#ff4d8b', '#1a3a3a'];
const GST_COLORS = ['#b8a4ed', '#ffb084', '#e8b94a'];
const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #b8b8b8',
  background: '#ffffff',
  fontSize: 13,
  fontFamily: 'var(--font-sans)',
};

/** Invoice value after credit and debit notes issued against it. */
const netOf = (i: Invoice) => (i.total || 0) + (i.debitNoteTotal || 0) - (i.creditNoteTotal || 0);

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg bg-surface-card px-4 text-center text-body-sm text-muted-foreground">
      {label}
    </div>
  );
}

const FEATURE = {
  pink: 'bg-pink text-white',
  teal: 'bg-teal text-white',
  lavender: 'bg-lavender text-ink',
  peach: 'bg-peach text-ink',
  ochre: 'bg-ochre text-ink',
  cream: 'bg-surface-card text-ink',
} as const;

export function DashboardAnalytics({
  invoices,
  customers,
  greetingName,
}: {
  invoices: Invoice[];
  customers: Customer[];
  greetingName?: string;
}) {
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const year = new Date().getFullYear();

  const kpis = useMemo(() => {
    // Net of credit / debit notes, so the dashboard agrees with History, Receipts and Reports.
    const totalSales = invoices.reduce((s, i) => s + netOf(i), 0);
    const collected = invoices.reduce((s, i) => s + Math.min(i.amountPaid || 0, netOf(i)), 0);
    const pending = invoices.reduce((s, i) => s + (i.balanceDue || 0), 0);
    const cgst = invoices.reduce((s, i) => s + i.cgst, 0);
    const sgst = invoices.reduce((s, i) => s + i.sgst, 0);
    const igst = invoices.reduce((s, i) => s + i.igst, 0);
    const gst = cgst + sgst + igst;
    const now = Date.now();
    const aging = invoices
      .filter((i) => i.balanceDue > 0.005)
      .reduce(
        (acc, i) => {
          const age = (now - new Date(i.createdAt).getTime()) / (1000 * 60 * 60 * 24);
          if (age > 30) acc.over30 += i.balanceDue;
          else acc.under30 += i.balanceDue;
          return acc;
        },
        { under30: 0, over30: 0 },
      );
    const collectedRate = totalSales > 0 ? Math.round((collected / totalSales) * 100) : 0;
    return {
      totalSales,
      collected,
      pending,
      gst,
      cgst,
      sgst,
      igst,
      invoiceCount: invoices.length,
      customerCount: customers.length,
      aging,
      collectedRate,
    };
  }, [invoices, customers]);

  const salesSeries = useMemo(() => {
    const map = new Map<string, { label: string; collected: number; pending: number; total: number; sort: number }>();
    for (const inv of invoices) {
      const d = new Date(inv.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      if (mode === 'year' && d.getFullYear() < year - 11) continue;
      const label =
        mode === 'month'
          ? d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
          : String(d.getFullYear());
      const sort = mode === 'month' ? d.getFullYear() * 12 + d.getMonth() : d.getFullYear();
      const key = String(sort);
      const cur = map.get(key) || { label, collected: 0, pending: 0, total: 0, sort };
      cur.collected += Math.min(inv.amountPaid || 0, netOf(inv));
      cur.pending += inv.balanceDue || 0;
      cur.total += netOf(inv);
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort).slice(-12);
  }, [invoices, mode, year]);

  const paymentSplit = useMemo(
    () =>
      [
        { name: 'Collected', value: kpis.collected },
        { name: 'Pending', value: Math.max(0, kpis.pending) },
      ].filter((d) => d.value > 0),
    [kpis.collected, kpis.pending],
  );

  const gstBars = useMemo(
    () => [
      { name: 'CGST', value: kpis.cgst },
      { name: 'SGST', value: kpis.sgst },
      { name: 'IGST', value: kpis.igst },
    ],
    [kpis.cgst, kpis.sgst, kpis.igst],
  );

  const recent = [...invoices]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 6);

  const topCustomers = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices) {
      map.set(inv.customerName || 'Unknown', (map.get(inv.customerName || 'Unknown') || 0) + netOf(inv));
    }
    return [...map.entries()]
      .map(([name, total]) => ({ name: name.length > 14 ? `${name.slice(0, 13)}…` : name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [invoices]);

  // Full company / display name — not just the first word ("Local" from "Local Business").
  const helloName = (greetingName || '').trim() || 'there';
  const hasSales = salesSeries.some((s) => s.total > 0);
  const hasGst = gstBars.some((g) => g.value > 0);

  const featureTiles = [
    { label: 'Collected', value: inr(kpis.collected), href: '/receipts', tone: 'pink' as const, hint: 'Receipts received' },
    { label: 'Pending', value: inr(kpis.pending), href: '/history?status=due', tone: 'teal' as const, hint: 'Outstanding dues' },
    { label: 'GST', value: inr(kpis.gst), href: '/gst', tone: 'lavender' as const,
      hint: invoices.some((i) => i.creditNoteTotal || i.debitNoteTotal) ? 'On invoices, before notes (see GST)' : 'Tax on sales',
    },
    { label: 'Overdue > 30d', value: inr(kpis.aging.over30), href: '/history?status=due', tone: 'peach' as const, hint: 'Aging receivables' },
    { label: 'Invoices', value: String(kpis.invoiceCount), href: '/history', tone: 'ochre' as const, hint: 'All bills' },
    { label: 'Customers', value: String(kpis.customerCount), href: '/customers', tone: 'cream' as const, hint: 'Directory size' },
  ];

  return (
    <div className="space-y-8 md:space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl space-y-3">
          <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-muted-foreground">Overview</p>
          <h1 className="font-display text-display-sm md:text-display-md text-ink">Hello {helloName}</h1>
          <p className="max-w-lg text-body-md text-body">
            Sales, collections and GST activity — built for clear, fast billing decisions.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/quotations/new">
              <FilePlus2 className="h-4 w-4" /> Quotation
            </Link>
          </Button>
          <Button asChild>
            <Link href="/invoice">
              <ReceiptText className="h-4 w-4" /> New invoice
            </Link>
          </Button>
        </div>
      </div>

      {/* Hero band */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="gst-ink-card flex flex-col justify-between gap-8 p-8 lg:col-span-7">
          <div className="space-y-3">
            <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-white/55">Total sales</p>
            <div className="font-display text-display-sm md:text-display-md text-white">{inr(kpis.totalSales)}</div>
            <p className="text-body-sm text-white/70">{kpis.collectedRate}% collected across {kpis.invoiceCount} invoices</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="on-dark-cta">
              <Link href="/invoice">Create invoice</Link>
            </Button>
            <Button asChild variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href="/history">View history</Link>
            </Button>
          </div>
        </div>

        <div className="rounded-3xl bg-surface-soft p-8 lg:col-span-5">
          <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-muted-foreground">Quick start</p>
          <h2 className="font-display mt-3 text-display-sm text-ink">Ship the next bill</h2>
          <p className="mt-3 text-body-sm text-body">
            Add a customer, pick HSN-coded products, and generate a GST invoice in one pass.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/customers">Add customer</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/products">Add product</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Saturated feature cards — pink → teal → lavender → peach → ochre → cream */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {featureTiles.map((tile) => (
          <Link
            key={tile.label}
            href={tile.href}
            className="group block rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div
              className={cn(
                'gst-feature-card flex min-h-[148px] flex-col justify-between transition duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_16px_36px_rgba(10,10,10,0.22)]',
                FEATURE[tile.tone],
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold uppercase tracking-[1.5px] opacity-75">{tile.label}</div>
                  <div className="mt-1 text-body-sm opacity-80">{tile.hint}</div>
                </div>
                <ArrowUpRight className="h-4 w-4 opacity-70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
              </div>
              <div className="font-display mt-6 text-[28px] tracking-tight md:text-[32px]">{tile.value}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Money flow */}
      <Card className="rounded-3xl border-border bg-canvas">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0 pb-4">
          <div className="gap-1">
            <CardTitle className="font-display text-title-lg">Money flow</CardTitle>
            <p className="text-body-sm text-muted-foreground">Collected vs pending over time</p>
          </div>
          <div className="flex gap-1 rounded-full bg-surface-card p-1 text-[13px]">
            <button
              type="button"
              className={cn(
                'rounded-full px-4 py-1.5 font-medium transition',
                mode === 'month' ? 'bg-canvas text-ink' : 'text-muted-foreground',
              )}
              onClick={() => setMode('month')}
            >
              Month
            </button>
            <button
              type="button"
              className={cn(
                'rounded-full px-4 py-1.5 font-medium transition',
                mode === 'year' ? 'bg-canvas text-ink' : 'text-muted-foreground',
              )}
              onClick={() => setMode('year')}
            >
              Year
            </button>
          </div>
        </CardHeader>
        <CardContent className="h-[320px]">
          {hasSales ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="collectedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff4d8b" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#ff4d8b" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pendingFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1a3a3a" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#1a3a3a" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#cfcfcf" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#2a2a2a' }} dy={6} />
                <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                <Tooltip formatter={(v) => inr(Number(v))} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                <Area type="monotone" dataKey="collected" stroke="#ff4d8b" strokeWidth={2.5} fill="url(#collectedFill)" name="Collected" />
                <Area type="monotone" dataKey="pending" stroke="#1a3a3a" strokeWidth={2.5} fill="url(#pendingFill)" name="Pending" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ChartEmpty label="Create invoices to see money flow" />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="rounded-3xl">
          <CardHeader className="gap-1 pb-4">
            <CardTitle className="font-display text-title-lg">Sales by period</CardTitle>
            <p className="text-body-sm text-muted-foreground">Stacked collected and pending</p>
          </CardHeader>
          <CardContent className="h-[260px]">
            {hasSales ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesSeries} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cfcfcf" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                  <Tooltip formatter={(v) => inr(Number(v))} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar dataKey="collected" stackId="a" fill="#ff4d8b" name="Collected" />
                  <Bar dataKey="pending" stackId="a" fill="#1a3a3a" radius={[8, 8, 0, 0]} name="Pending" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty label="No sales data yet" />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="gap-1 pb-4">
            <CardTitle className="font-display text-title-lg">GST breakup</CardTitle>
            <p className="text-body-sm text-muted-foreground">CGST, SGST and IGST</p>
          </CardHeader>
          <CardContent className="h-[260px]">
            {hasGst ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gstBars} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cfcfcf" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                  <Tooltip formatter={(v) => inr(Number(v))} contentStyle={tooltipStyle} />
                  <Bar dataKey="value" radius={[10, 10, 0, 0]} name="Tax">
                    {gstBars.map((_, i) => (
                      <Cell key={i} fill={GST_COLORS[i % GST_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty label="No GST amounts yet" />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="gap-1 pb-4">
            <CardTitle className="font-display text-title-lg">Payment split</CardTitle>
            <p className="text-body-sm text-muted-foreground">Collected versus outstanding</p>
          </CardHeader>
          <CardContent className="h-[260px]">
            {paymentSplit.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentSplit} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={4} strokeWidth={0}>
                    {paymentSplit.map((_, i) => (
                      <Cell key={i} fill={SPLIT_COLORS[i % SPLIT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => inr(Number(v))} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty label="No payment data yet" />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="gap-1 pb-4">
            <CardTitle className="font-display text-title-lg">Top customers</CardTitle>
            <p className="text-body-sm text-muted-foreground">Highest billed accounts</p>
          </CardHeader>
          <CardContent className="h-[260px]">
            {topCustomers.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topCustomers} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cfcfcf" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={96} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#2a2a2a' }} />
                  <Tooltip formatter={(v) => inr(Number(v))} contentStyle={tooltipStyle} />
                  <Bar dataKey="total" fill="#b8a4ed" radius={[0, 10, 10, 0]} name="Sales" barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty label="No customer sales yet" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="rounded-3xl lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
            <div className="gap-1">
              <CardTitle className="font-display text-title-lg">Transactions</CardTitle>
              <p className="text-body-sm text-muted-foreground">Latest invoices</p>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href="/history">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="gap-1">
            {recent.map((r) => (
              <Link
                key={r.id}
                href={`/history?view=${encodeURIComponent(r.id)}`}
                className="flex items-center gap-3 rounded-lg px-2 py-3 transition hover:bg-surface-card"
              >
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold',
                    r.paymentState === 'paid' ? 'bg-mint text-ink' : 'bg-coral/30 text-ink',
                  )}
                >
                  {r.paymentState === 'paid' ? 'PAID' : r.paymentState === 'partial' ? 'PART' : 'DUE'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-title-sm text-ink">{r.customerName || r.billNumber}</div>
                  <div className="text-[13px] text-muted-foreground">
                    {r.billNumber} · {r.createdAt.slice(0, 10)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-title-sm tabular-nums text-ink">{inr(r.total)}</div>
                  {r.paymentState === 'partial' ? (
                    <div className="text-[12px] text-muted-foreground">{inr(r.balanceDue)} due</div>
                  ) : null}
                </div>
              </Link>
            ))}
            {!recent.length ? (
              <div className="rounded-lg bg-surface-card px-4 py-10 text-center text-body-sm text-muted-foreground">
                No invoices yet —{' '}
                <Link className="font-semibold text-ink underline" href="/invoice">
                  create your first
                </Link>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl bg-teal p-8 text-white">
            <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-white/60">Featured</p>
            <h3 className="font-display mt-3 text-[28px] tracking-tight text-white">Quotation Maker</h3>
            <p className="mt-3 text-body-sm text-white/75">Draft a quote, then convert to a tax invoice when the deal closes.</p>
            <Button asChild className="on-dark-cta mt-6">
              <Link href="/quotations/new">Open maker</Link>
            </Button>
          </div>

          <Card className="rounded-3xl bg-surface-card">
            <CardHeader className="gap-1 pb-3">
              <CardTitle className="font-display text-title-lg">Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {[
                { href: '/invoice', label: 'New Invoice', hint: 'Create GST tax invoice' },
                { href: '/quotations', label: 'Quotation History', hint: 'Open or convert quotes' },
                { href: '/customers', label: 'Customers', hint: 'Grow your directory' },
                { href: '/products', label: 'Products', hint: 'HSN + GST ready' },
              ].map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className="group flex items-center justify-between rounded-lg border border-ink/20 bg-canvas px-3.5 py-3.5 transition hover:border-ink hover:bg-surface-soft hover:shadow-md"
                >
                  <div>
                    <div className="text-title-sm text-ink">{a.label}</div>
                    <div className="text-[13px] text-muted-foreground">{a.hint}</div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
