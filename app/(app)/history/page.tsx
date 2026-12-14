'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { naturalDocNumberCompare } from '@shared/bill-number';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SpreadsheetImportDialog } from '@/components/spreadsheet-import-dialog';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PaymentBadge } from '@/components/payment-badge';
import { RecordPaymentDialog, refreshLedger } from '@/components/record-payment-dialog';
import { DocumentPreviewModal } from '@/components/document-preview-modal';
import { RowActions } from '@/components/row-actions';
import type { Customer, Invoice, InvoiceItem } from '@shared/schema';
import { computeLine } from '@shared/gst';

type PayFilter = 'all' | 'due' | 'unpaid' | 'partial' | 'paid';

const PAY_FILTERS: { id: PayFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'due', label: 'Outstanding' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'partial', label: 'Partly paid' },
  { id: 'paid', label: 'Paid' },
];

function csvEscape(v: string | number) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function HistoryPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [payFilter, setPayFilter] = useState<PayFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [preview, setPreview] = useState<Invoice | null>(null);

  // Deep links: /history?q=…&status=… and /history?view=<invoice id>
  useEffect(() => {
    const q = searchParams.get('q');
    const status = searchParams.get('status');
    if (q) setSearch(q);
    if (status && PAY_FILTERS.some((f) => f.id === status)) setPayFilter(status as PayFilter);
  }, [searchParams]);

  useEffect(() => {
    const viewId = searchParams.get('view');
    if (!viewId || !data.length) return;
    const match = data.find((r) => r.id === viewId || r.billNumber === viewId);
    if (match) setPreview(match);
  }, [searchParams, data]);

  const openPreview = (r: Invoice) => {
    setPreview(r);
    const next = new URLSearchParams(searchParams.toString());
    next.set('view', r.id);
    router.replace(`/history?${next.toString()}`, { scroll: false });
  };

  const closePreview = (open: boolean) => {
    if (open) return;
    setPreview(null);
    if (!searchParams.get('view')) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete('view');
    const qs = next.toString();
    router.replace(qs ? `/history?${qs}` : '/history', { scroll: false });
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = data.filter((i) => {
      if (payFilter === 'due' ? i.paymentState === 'paid' : payFilter !== 'all' && i.paymentState !== payFilter) {
        return false;
      }
      const day = String(i.createdAt || '').slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (!q) return true;
      return (
        i.billNumber.toLowerCase().includes(q) ||
        i.customerName.toLowerCase().includes(q) ||
        i.customerGstin.toLowerCase().includes(q)
      );
    });
    list = [...list].sort((a, b) => naturalDocNumberCompare(a.billNumber, b.billNumber));
    if (order === 'desc') list.reverse();
    return list;
  }, [data, search, order, payFilter, fromDate, toDate]);

  const totals = useMemo(() => {
    const amount = rows.reduce((s, r) => s + (r.total || 0), 0);
    const due = rows.reduce((s, r) => s + (r.balanceDue || 0), 0);
    const open = data.filter((r) => r.paymentState !== 'paid').length;
    return { amount, due, open, count: rows.length };
  }, [rows, data]);

  const pay = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'pending' | 'completed' }) =>
      api.invoices.setPayment(id, status),
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success('Payment updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.invoices.remove(id),
    onSuccess: async () => {
      await refreshLedger(qc);
      toast.success('Invoice deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportCsv = () => {
    const header = ['bill_number', 'customer', 'gstin', 'date', 'amount', 'received', 'balance_due', 'payment'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          csvEscape(r.billNumber),
          csvEscape(r.customerName),
          csvEscape(r.customerGstin || ''),
          csvEscape(r.createdAt.slice(0, 10)),
          csvEscape(r.total),
          csvEscape(r.amountPaid),
          csvEscape(r.balanceDue),
          csvEscape(r.paymentState),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} invoice(s)`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Invoice History"
        description={`${data.length} invoices · showing ${totals.count} · ${inr(totals.amount)} billed · ${inr(totals.due)} still to collect`}
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
              Export CSV
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              Import CSV
            </Button>
            <Button asChild>
              <Link href="/invoice">New Invoice</Link>
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-base">All invoices</CardTitle>
            <div className="flex flex-wrap gap-2">
              {PAY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPayFilter(f.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs ${
                    payFilter === f.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-muted'
                  }`}
                >
                  {f.label}
                  {f.id !== 'all'
                    ? ` (${data.filter((d) => (f.id === 'due' ? d.paymentState !== 'paid' : d.paymentState === f.id)).length})`
                    : ''}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_11rem_11rem_13rem]">
            <Input
              className="w-full"
              placeholder="Search bill number, customer, or GSTIN…"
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
            {(fromDate || toDate || payFilter !== 'all' || search) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setFromDate('');
                  setToDate('');
                  setPayFilter('all');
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
              title="No invoices yet"
              description="Create your first tax invoice or import a CSV backup."
              action={
                <div className="flex gap-2">
                  <Button asChild>
                    <Link href="/invoice">New invoice</Link>
                  </Button>
                  <Button variant="outline" onClick={() => setImportOpen(true)}>
                    Import CSV
                  </Button>
                </div>
              }
            />
          ) : (
            <table className="w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-[16%]" />
                <col className="w-[20%]" />
                <col className="w-[11%]" />
                <col className="w-[13%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead className="text-muted-foreground">
                <tr className="border-b">
                  <th className="px-2 pb-2 text-left font-medium">Bill No.</th>
                  <th className="px-2 pb-2 text-left font-medium">Customer</th>
                  <th className="px-2 pb-2 text-left font-medium">Date</th>
                  <th className="px-2 pb-2 text-right font-medium">Amount</th>
                  <th className="px-2 pb-2 text-right font-medium">Received</th>
                  <th className="px-2 pb-2 text-left font-medium">Payment</th>
                  <th className="px-2 pb-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t align-middle">
                    <td className="px-2 py-2.5 font-medium">
                      <button type="button" className="text-left hover:underline" onClick={() => openPreview(r)}>
                        {r.billNumber}
                      </button>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="truncate">{r.customerName}</div>
                      <div className="truncate text-xs text-muted-foreground">{r.customerGstin || 'B2C'}</div>
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">{r.createdAt.slice(0, 10)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap">
                      <div>{inr(r.total)}</div>
                      {r.creditNoteTotal || r.debitNoteTotal ? (
                        <div className="text-xs text-muted-foreground">
                          {r.creditNoteTotal ? `−${inr(r.creditNoteTotal)} credit` : ''}
                          {r.creditNoteTotal && r.debitNoteTotal ? ' · ' : ''}
                          {r.debitNoteTotal ? `+${inr(r.debitNoteTotal)} debit` : ''}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap">{inr(r.amountPaid)}</td>
                    <td className="px-2 py-2.5">
                      <PaymentBadge invoice={r} />
                    </td>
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
                          ...(r.paymentState !== 'paid'
                            ? [
                                {
                                  label: 'Record payment',
                                  onClick: () => setPaying(r),
                                },
                                {
                                  label: 'Mark paid',
                                  disabled: pay.isPending,
                                  onClick: () => pay.mutate({ id: r.id, status: 'completed' as const }),
                                },
                              ]
                            : [
                                {
                                  label: 'Receipts',
                                  href: `/receipts?q=${encodeURIComponent(r.billNumber)}`,
                                },
                              ]),
                          { label: 'Edit', href: `/invoice/${r.id}/edit` },
                          {
                            label: 'Delete',
                            variant: 'destructive' as const,
                            separatorBefore: true,
                            onClick: () => {
                              const extra =
                                r.amountPaid > 0 || r.creditNoteTotal || r.debitNoteTotal
                                  ? '\n\nIts receipts and credit/debit notes are kept in their own pages, but will no longer be linked to an invoice.'
                                  : '';
                              if (confirm(`Delete invoice ${r.billNumber}?${extra}`)) del.mutate(r.id);
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      No invoices match these filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <RecordPaymentDialog open={!!paying} onOpenChange={(v) => !v && setPaying(null)} invoice={paying} />

      <DocumentPreviewModal
        open={!!preview}
        onOpenChange={closePreview}
        doc={preview}
        settings={settings.data || null}
        kind="invoice"
      />

      <SpreadsheetImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        kind="invoices"
        onImport={async (rows) => {
          if (!settings.data) throw new Error('Settings not loaded');
          const groups = new Map<string, Record<string, string>[]>();
          for (const row of rows) {
            const key = row.bill_number || row.billnumber || `AUTO-${groups.size + 1}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(row);
          }
          let ok = 0;
          let failed = 0;
          for (const [billNumber, group] of groups) {
            try {
              const head = group[0];
              const customer: Customer = {
                id: '',
                name: head.customer_name || head.customer || 'Imported customer',
                address: head.customer_address || head.address || '',
                gstin: (head.customer_gstin || head.gstin || '').toUpperCase(),
              };
              const savedCustomer = await api.customers.save(customer);
              const items: InvoiceItem[] = group.map((r) => {
                const quantity = Number(r.qty || r.quantity || 1);
                const price = Number(r.price || r.rate || 0);
                const gstRate = Number(r.gst_rate || r.gst || 18);
                const calc = computeLine(quantity, price, gstRate);
                return {
                  productName: r.product_name || r.product || 'Item',
                  hsnCode: r.hsn || '',
                  quantity,
                  price,
                  gstRate,
                  gstAmount: calc.gstAmount,
                  total: calc.total,
                  uom: 'NOS',
                };
              });
              await api.invoices.save({
                billNumber,
                documentDate: head.date || new Date().toISOString().slice(0, 10),
                customer: savedCustomer,
                items,
                discount: Number(head.discount || 0),
                settings: settings.data,
              });
              ok++;
            } catch {
              failed++;
            }
          }
          await qc.invalidateQueries({ queryKey: ['invoices'] });
          await qc.invalidateQueries({ queryKey: ['customers'] });
          return { ok, failed };
        }}
      />
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Loading…</div>}>
      <HistoryPageInner />
    </Suspense>
  );
}
