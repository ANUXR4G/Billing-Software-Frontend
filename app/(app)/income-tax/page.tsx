'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { parseCsv, rowsToObjects } from '@/lib/csv';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type BankRow = {
  date: string;
  description: string;
  debit: number;
  credit: number;
  kind: 'interest' | 'in' | 'out' | 'unknown';
};

function classifyBank(desc: string, debit: number, credit: number): BankRow['kind'] {
  const d = desc.toUpperCase();
  if (/INTEREST|INT\.PD|INT CR|SAVINGS INTEREST|INT\s/.test(d) && credit > 0) return 'interest';
  if (credit > 0) return 'in';
  if (debit > 0) return 'out';
  return 'unknown';
}

export default function IncomeTaxPage() {
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const expenses = useQuery({ queryKey: ['expenses'], queryFn: api.expenses.list });
  const notes = useQuery({ queryKey: ['notes'], queryFn: api.notes.list });
  const purchases = useQuery({ queryKey: ['purchases'], queryFn: api.purchases.list });
  const [bankRows, setBankRows] = useState<BankRow[]>([]);

  const summary = useMemo(() => {
    // Income is the taxable value of sales: GST collected is owed to the government, not income.
    // Credit notes reduce it, debit notes add to it.
    const invoiceTaxable = (invoices.data || []).reduce((s, i) => s + (i.subtotal - i.discount), 0);
    const creditTaxable = (notes.data || [])
      .filter((n) => n.kind !== 'debit')
      .reduce((s, n) => s + Number(n.taxable || 0), 0);
    const debitTaxable = (notes.data || [])
      .filter((n) => n.kind === 'debit')
      .reduce((s, n) => s + Number(n.taxable || 0), 0);
    const sales = invoiceTaxable - creditTaxable + debitTaxable;
    const purchaseTotal = (purchases.data || []).reduce(
      (s, p) => s + Number(((p.totals as { taxable?: number }) || {}).taxable || 0),
      0,
    );
    const byCat = new Map<string, number>();
    for (const e of expenses.data || []) {
      const cat = String(e.category || 'Other');
      byCat.set(cat, (byCat.get(cat) || 0) + Number(e.amount || 0));
    }
    const expenseTotal = [...byCat.values()].reduce((s, n) => s + n, 0);
    const profit = sales - purchaseTotal - expenseTotal;
    const interest = bankRows.filter((r) => r.kind === 'interest').reduce((s, r) => s + r.credit, 0);
    const bankIn = bankRows.filter((r) => r.kind === 'in').reduce((s, r) => s + r.credit, 0);
    const bankOut = bankRows.filter((r) => r.kind === 'out').reduce((s, r) => s + r.debit, 0);
    return {
      sales,
      purchaseTotal,
      expenseTotal,
      profit,
      interest,
      bankIn,
      bankOut,
      rows: [...byCat.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [invoices.data, expenses.data, notes.data, purchases.data, bankRows]);

  const onBankCsv = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const objects = rowsToObjects(parseCsv(text));
    const parsed: BankRow[] = objects.map((o) => {
      const description = o.description || o.narration || o.particulars || o.remarks || '';
      const debit = Number(o.debit || o.withdrawal || o.dr || 0);
      const credit = Number(o.credit || o.deposit || o.cr || 0);
      return {
        date: o.date || o.txn_date || o.valuedate || '',
        description,
        debit,
        credit,
        kind: classifyBank(description, debit, credit),
      };
    });
    setBankRows(parsed);
    toast.success(`Parsed ${parsed.length} bank rows`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Income Tax"
        description="Indicative P&L from your books (sales excl. GST after credit/debit notes, purchases, expenses) + optional bank CSV helper (India). Not a filing."
        actions={
          <label className="inline-flex h-10 cursor-pointer items-center rounded-md border bg-background px-4 text-sm hover:bg-muted">
            Upload bank CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => onBankCsv(e.target.files?.[0] || null)}
            />
          </label>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Turnover (excl. GST)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{inr(summary.sales)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Purchases (excl. GST)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{inr(summary.purchaseTotal)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Expenses</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{inr(summary.expenseTotal)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Indicative profit</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{inr(summary.profit)}</CardContent>
        </Card>
      </div>

      {bankRows.length ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Bank credits</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-semibold">{inr(summary.bankIn)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Bank debits</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-semibold">{inr(summary.bankOut)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Likely interest income</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-semibold">{inr(summary.interest)}</CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Expense heads</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="pb-2">Category</th>
                  <th className="pb-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map(([cat, amt]) => (
                  <tr key={cat} className="border-t">
                    <td className="py-2">{cat}</td>
                    <td className="py-2 text-right">{inr(amt)}</td>
                  </tr>
                ))}
                {!summary.rows.length ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-muted-foreground">
                      Add expenses to build your ITR summary.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Bank statement preview</CardTitle>
            {bankRows.length ? <Badge variant="secondary">{bankRows.length} rows</Badge> : null}
          </CardHeader>
          <CardContent className="max-h-80 overflow-auto">
            {bankRows.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Narration</th>
                    <th className="pb-2">Tag</th>
                    <th className="pb-2 text-right">Dr/Cr</th>
                  </tr>
                </thead>
                <tbody>
                  {bankRows.slice(0, 40).map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="py-1.5 whitespace-nowrap">{r.date}</td>
                      <td className="py-1.5">{r.description.slice(0, 48)}</td>
                      <td className="py-1.5 capitalize">{r.kind}</td>
                      <td className="py-1.5 text-right">
                        {r.credit ? `+${inr(r.credit)}` : r.debit ? `-${inr(r.debit)}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-muted-foreground">
                Upload a bank CSV (columns like date, description/narration, debit, credit). Interest-like
                narrations are tagged for Schedule OS hints.
              </p>
            )}
            {bankRows.length ? (
              <Button className="mt-3" variant="outline" size="sm" onClick={() => setBankRows([])}>
                Clear bank rows
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
