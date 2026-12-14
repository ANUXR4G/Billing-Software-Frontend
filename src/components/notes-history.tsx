'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export type NoteRecord = Record<string, unknown>;

type KindFilter = 'all' | 'credit' | 'debit';
type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

const PAGE_SIZE = 25;
const GST_RATES = [0, 5, 12, 18, 28];

function kindOf(n: NoteRecord): 'credit' | 'debit' {
  return n.kind === 'debit' ? 'debit' : 'credit';
}

function text(v: unknown) {
  return String(v ?? '');
}

function amount(v: unknown) {
  return Number(v || 0);
}

function csvEscape(v: string | number) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function NotesHistory({
  notes,
  loading,
  onEdit,
  onDelete,
  onCreate,
}: {
  notes: NoteRecord[];
  loading?: boolean;
  onEdit: (note: NoteRecord) => void;
  onDelete: (id: string) => void;
  onCreate: () => void;
}) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('all');
  const [gstRate, setGstRate] = useState('all');
  const [sort, setSort] = useState<SortKey>('date-desc');
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [search, kind, fromDate, toDate, reason, gstRate, sort]);

  const reasons = useMemo(
    () => [...new Set(notes.map((n) => text(n.reason)).filter(Boolean))].sort(),
    [notes],
  );

  const counts = useMemo(
    () => ({
      all: notes.length,
      credit: notes.filter((n) => kindOf(n) === 'credit').length,
      debit: notes.filter((n) => kindOf(n) === 'debit').length,
    }),
    [notes],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (kind !== 'all' && kindOf(n) !== kind) return false;
      const day = text(n.date).slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      if (reason !== 'all' && text(n.reason) !== reason) return false;
      if (gstRate !== 'all' && amount(n.gstRate) !== Number(gstRate)) return false;
      if (!q) return true;
      const hay = [
        n.noteNumber,
        n.partyName,
        n.partyGstin,
        n.againstInvoice,
        n.reason,
        n.note,
      ]
        .map(text)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'date-asc':
          return text(a.date).localeCompare(text(b.date));
        case 'amount-desc':
          return amount(b.total) - amount(a.total);
        case 'amount-asc':
          return amount(a.total) - amount(b.total);
        default:
          return text(b.date).localeCompare(text(a.date));
      }
    });
  }, [notes, search, kind, fromDate, toDate, reason, gstRate, sort]);

  const summary = useMemo(() => {
    let credit = 0;
    let debit = 0;
    let gst = 0;
    let creditCount = 0;
    let debitCount = 0;
    for (const n of rows) {
      const total = amount(n.total);
      gst += amount(n.gstAmount);
      if (kindOf(n) === 'debit') {
        debit += total;
        debitCount += 1;
      } else {
        credit += total;
        creditCount += 1;
      }
    }
    return { credit, debit, gst, creditCount, debitCount, net: debit - credit };
  }, [rows]);

  const filtersActive =
    Boolean(search) ||
    kind !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    reason !== 'all' ||
    gstRate !== 'all';

  const clearFilters = () => {
    setSearch('');
    setKind('all');
    setFromDate('');
    setToDate('');
    setReason('all');
    setGstRate('all');
  };

  const exportCsv = () => {
    const header = [
      'date',
      'type',
      'note_number',
      'party',
      'gstin',
      'against_invoice',
      'against_invoice_date',
      'reason',
      'taxable',
      'gst_rate',
      'gst_amount',
      'total',
      'remarks',
    ];
    const lines = [
      header.join(','),
      ...rows.map((n) =>
        [
          csvEscape(text(n.date).slice(0, 10)),
          csvEscape(kindOf(n)),
          csvEscape(text(n.noteNumber)),
          csvEscape(text(n.partyName)),
          csvEscape(text(n.partyGstin)),
          csvEscape(text(n.againstInvoice)),
          csvEscape(text(n.againstInvoiceDate)),
          csvEscape(text(n.reason)),
          csvEscape(amount(n.taxable)),
          csvEscape(amount(n.gstRate)),
          csvEscape(amount(n.gstAmount)),
          csvEscape(amount(n.total)),
          csvEscape(text(n.note)),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credit-debit-notes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} note(s)`);
  };

  const visible = rows.slice(0, limit);
  const remaining = rows.length - visible.length;

  const stats = [
    { label: 'Notes shown', value: String(rows.length), hint: `of ${notes.length} total` },
    { label: 'Credit notes', value: inr(summary.credit), hint: `${summary.creditCount} note(s) · reduces sales` },
    { label: 'Debit notes', value: inr(summary.debit), hint: `${summary.debitCount} note(s) · adds charges` },
    {
      label: 'Net effect',
      value: `${summary.net >= 0 ? '+' : '−'}${inr(Math.abs(summary.net))}`,
      hint: `Debit − credit · GST ${inr(summary.gst)}`,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-surface-soft p-4">
            <div className="text-[13px] font-semibold uppercase tracking-[1.5px] text-muted-foreground">
              {s.label}
            </div>
            <div className="mt-2 font-display text-[26px] tracking-tight text-ink">{s.value}</div>
            <div className="mt-1 text-[13px] text-muted-foreground">{s.hint}</div>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-base">Note history</CardTitle>
            <div className="flex flex-wrap gap-2">
              {(['all', 'credit', 'debit'] as KindFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setKind(f)}
                  className={`rounded-md border px-3 py-1.5 text-[13px] font-medium capitalize ${
                    kind === f
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-muted'
                  }`}
                >
                  {f === 'all' ? 'All' : `${f} notes`} ({counts[f]})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <Input
              className="w-full sm:col-span-2 xl:col-span-1"
              placeholder="Search number, party, GSTIN, invoice, reason…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Input
              type="date"
              className="w-full"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <Input
              type="date"
              className="w-full"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <select
              className={nativeSelectClassName}
              aria-label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              <option value="all">All reasons</option>
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              className={nativeSelectClassName}
              aria-label="GST rate"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
            >
              <option value="all">All GST %</option>
              {GST_RATES.map((r) => (
                <option key={r} value={String(r)}>
                  {r}%
                </option>
              ))}
            </select>
            <select
              className={nativeSelectClassName}
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="amount-desc">Amount: high to low</option>
              <option value="amount-asc">Amount: low to high</option>
            </select>
            {filtersActive ? (
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
            <Button variant="outline" className="sm:ml-auto" onClick={exportCsv} disabled={!rows.length}>
              Export CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : !notes.length ? (
            <EmptyState
              title="No notes yet"
              description="Credit notes reduce a sale. Debit notes add a charge."
              action={<Button onClick={onCreate}>Create a note</Button>}
            />
          ) : (
            <>
              <table className="w-full min-w-[1060px] text-sm [&_td]:pr-4 [&_th]:whitespace-nowrap [&_th]:pr-4 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Type</th>
                    <th className="pb-2">Number</th>
                    <th className="pb-2">Party</th>
                    <th className="pb-2">Against invoice</th>
                    <th className="pb-2">Reason</th>
                    <th className="pb-2 text-right">Taxable</th>
                    <th className="pb-2 text-right">GST</th>
                    <th className="pb-2 text-right">Total</th>
                    <th className="pb-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((n) => {
                    const k = kindOf(n);
                    return (
                      <tr key={text(n.id)} className="border-t align-top">
                        <td className="whitespace-nowrap py-2">{text(n.date).slice(0, 10)}</td>
                        <td className="py-2">
                          <Badge variant={k === 'debit' ? 'success' : 'warning'} className="capitalize">
                            {k}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap py-2 font-medium">{text(n.noteNumber)}</td>
                        <td className="py-2">
                          <div>{text(n.partyName)}</div>
                          <div className="text-[13px] text-muted-foreground">
                            {text(n.partyGstin) || 'Unregistered'}
                          </div>
                        </td>
                        <td className="py-2">
                          <div>{text(n.againstInvoice) || '—'}</div>
                          {n.againstInvoiceDate ? (
                            <div className="text-[13px] text-muted-foreground">
                              {text(n.againstInvoiceDate).slice(0, 10)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2">{text(n.reason) || '—'}</td>
                        <td className="whitespace-nowrap py-2 text-right tabular-nums">{inr(amount(n.taxable))}</td>
                        <td className="whitespace-nowrap py-2 text-right tabular-nums">
                          {inr(amount(n.gstAmount))}
                          <div className="text-[13px] text-muted-foreground">{amount(n.gstRate)}%</div>
                        </td>
                        <td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums">
                          {k === 'credit' ? '−' : '+'}
                          {inr(amount(n.total))}
                        </td>
                        <td className="py-2">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="outline" onClick={() => onEdit(n)}>
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                if (confirm(`Delete ${k} note ${text(n.noteNumber)}?`)) onDelete(text(n.id));
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-muted-foreground">
                        No notes match these filters.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
              {remaining > 0 ? (
                <div className="mt-4 flex justify-center">
                  <Button variant="outline" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                    Show more ({remaining} remaining)
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
