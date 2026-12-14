'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { naturalDocNumberCompare, todayIso } from '@shared/bill-number';
import type { Quotation } from '@shared/schema';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { DocumentPreviewModal } from '@/components/document-preview-modal';
import { RowActions } from '@/components/row-actions';

type StatusFilter = 'all' | 'open' | 'expired' | 'invoiced';

function csvEscape(v: string | number) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function QuotationsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['quotations'], queryFn: api.quotations.list });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [preview, setPreview] = useState<Quotation | null>(null);

  // Deep link: /quotations?view=<id>
  useEffect(() => {
    const viewId = searchParams.get('view');
    if (!viewId || !data.length) return;
    const match = data.find((r) => r.id === viewId || r.quoteNumber === viewId);
    if (match) setPreview(match);
  }, [searchParams, data]);

  const statusOf = (r: Quotation): Exclude<StatusFilter, 'all'> => {
    if (r.status === 'invoiced') return 'invoiced';
    if (r.validUntil && r.validUntil < todayIso()) return 'expired';
    return 'open';
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = data.filter((i) => {
      const st = statusOf(i);
      if (status !== 'all' && st !== status) return false;
      const day = String(i.createdAt || '').slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (!q) return true;
      return (
        i.quoteNumber.toLowerCase().includes(q) ||
        i.customerName.toLowerCase().includes(q) ||
        i.customerGstin.toLowerCase().includes(q)
      );
    });
    list = [...list].sort((a, b) => naturalDocNumberCompare(a.quoteNumber, b.quoteNumber));
    if (order === 'desc') list.reverse();
    return list;
  }, [data, search, order, status, fromDate, toDate]);

  const counts = useMemo(() => {
    const open = data.filter((r) => statusOf(r) === 'open').length;
    const expired = data.filter((r) => statusOf(r) === 'expired').length;
    const invoiced = data.filter((r) => statusOf(r) === 'invoiced').length;
    const amount = rows.reduce((s, r) => s + (r.total || 0), 0);
    return { open, expired, invoiced, amount, shown: rows.length };
  }, [data, rows]);

  const del = useMutation({
    mutationFn: (id: string) => api.quotations.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['quotations'] });
      toast.success('Quotation deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const badgeFor = (r: Quotation) => {
    const st = statusOf(r);
    if (st === 'invoiced') return <Badge variant="secondary">Invoiced</Badge>;
    if (st === 'expired') return <Badge variant="warning">Expired</Badge>;
    return <Badge variant="success">Open</Badge>;
  };

  const openPreview = (r: Quotation) => {
    setPreview(r);
    router.replace(`/quotations?view=${encodeURIComponent(r.id)}`, { scroll: false });
  };

  const closePreview = (open: boolean) => {
    if (open) return;
    setPreview(null);
    if (searchParams.get('view')) router.replace('/quotations', { scroll: false });
  };

  const exportCsv = () => {
    const header = ['quote_number', 'customer', 'gstin', 'date', 'valid_until', 'amount', 'status'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          csvEscape(r.quoteNumber),
          csvEscape(r.customerName),
          csvEscape(r.customerGstin || ''),
          csvEscape(r.createdAt.slice(0, 10)),
          csvEscape(r.validUntil || ''),
          csvEscape(r.total),
          csvEscape(statusOf(r)),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quotations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} quotation(s)`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Quotation History"
        description={`${data.length} quotations · showing ${counts.shown} · ${inr(counts.amount)}`}
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
              Export CSV
            </Button>
            <Button asChild>
              <Link href="/quotations/new">Quotation Maker</Link>
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-base">All quotations</CardTitle>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'All'],
                  ['open', `Open (${counts.open})`],
                  ['expired', `Expired (${counts.expired})`],
                  ['invoiced', `Invoiced (${counts.invoiced})`],
                ] as [StatusFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatus(key)}
                  className={`rounded-md border px-3 py-1.5 text-xs ${
                    status === key
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-muted'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_11rem_11rem_13rem]">
            <Input
              className="w-full"
              placeholder="Search quote number, customer, or GSTIN…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Input type="date" className="w-full" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input type="date" className="w-full" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            <select
              className={nativeSelectClassName}
              value={order}
              onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')}
            >
              <option value="desc">Newest / high no.</option>
              <option value="asc">Oldest / low no.</option>
            </select>
            {(fromDate || toDate || status !== 'all' || search) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setFromDate('');
                  setToDate('');
                  setStatus('all');
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {isLoading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : !data.length ? (
            <EmptyState
              title="No quotations yet"
              description="Create a quote in Quotation Maker, then convert it to an invoice when accepted."
              action={
                <Button asChild>
                  <Link href="/quotations/new">Open Quotation Maker</Link>
                </Button>
              }
            />
          ) : (
            <table className="w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[22%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[12%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead className="text-muted-foreground">
                <tr className="border-b">
                  <th className="px-2 pb-2 text-left font-medium">Quote No.</th>
                  <th className="px-2 pb-2 text-left font-medium">Customer</th>
                  <th className="px-2 pb-2 text-left font-medium">Date</th>
                  <th className="px-2 pb-2 text-right font-medium">Amount</th>
                  <th className="px-2 pb-2 text-left font-medium">Status</th>
                  <th className="px-2 pb-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t align-middle">
                    <td className="px-2 py-2.5 font-medium">
                      <button type="button" className="text-left hover:underline" onClick={() => openPreview(r)}>
                        {r.quoteNumber}
                      </button>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="truncate">{r.customerName}</div>
                      <div className="truncate text-xs text-muted-foreground">{r.customerGstin || 'B2C'}</div>
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <div>{r.createdAt.slice(0, 10)}</div>
                      <div className="text-xs text-muted-foreground">Valid {r.validUntil}</div>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap">{inr(r.total)}</td>
                    <td className="px-2 py-2.5">{badgeFor(r)}</td>
                    <td className="px-2 py-2.5 text-right">
                      <RowActions
                        primary={
                          <Button
                            size="sm"
                            variant="outline"
                            className="bg-white dark:bg-white dark:text-[#0a0a0a] dark:hover:bg-[#f5f0e6]"
                            onClick={() => openPreview(r)}
                          >
                            View
                          </Button>
                        }
                        items={[
                          ...(statusOf(r) === 'open'
                            ? [
                                {
                                  label: 'Convert to invoice',
                                  href: `/invoice?quotation=${encodeURIComponent(r.id)}`,
                                },
                              ]
                            : []),
                          { label: 'Edit', href: `/quotations/${r.id}/edit` },
                          {
                            label: 'Delete',
                            variant: 'destructive' as const,
                            separatorBefore: true,
                            onClick: () => {
                              if (confirm(`Delete quotation ${r.quoteNumber}?`)) del.mutate(r.id);
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      No quotations match these filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <DocumentPreviewModal
        open={!!preview}
        onOpenChange={closePreview}
        doc={preview}
        settings={settings.data || null}
        kind="quotation"
        onConvertHref={
          preview && statusOf(preview) === 'open'
            ? `/invoice?quotation=${encodeURIComponent(preview.id)}`
            : undefined
        }
      />
    </div>
  );
}

export default function QuotationsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <QuotationsPageInner />
    </Suspense>
  );
}
