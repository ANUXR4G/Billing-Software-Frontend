'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function ReportsPage() {
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const expenses = useQuery({ queryKey: ['expenses'], queryFn: api.expenses.list });
  const products = useQuery({ queryKey: ['products'], queryFn: api.products.list });

  const summary = useMemo(() => {
    const inv = invoices.data || [];
    // Same figures as the dashboard: invoice value after credit / debit notes, money actually received,
    // and what each invoice still owes.
    const net = (i: (typeof inv)[number]) => i.total + i.debitNoteTotal - i.creditNoteTotal;
    const sales = inv.reduce((s, i) => s + net(i), 0);
    const pending = inv.reduce((s, i) => s + i.balanceDue, 0);
    const collected = inv.reduce((s, i) => s + Math.min(i.amountPaid, net(i)), 0);
    const gst = inv.reduce((s, i) => s + i.cgst + i.sgst + i.igst, 0);
    const expenseTotal = (expenses.data || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    const lowStock = (products.data || []).filter((p) => Number(p.stock) <= 5);
    const byCustomer = new Map<string, number>();
    for (const i of inv) byCustomer.set(i.customerName, (byCustomer.get(i.customerName) || 0) + net(i));
    const outstanding = [...byCustomer.entries()]
      .map(([name, total]) => ({
        name,
        total,
        pending: inv.filter((i) => i.customerName === name).reduce((s, i) => s + i.balanceDue, 0),
      }))
      .filter((r) => r.pending > 0)
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 10);
    return { sales, pending, collected, gst, expenseTotal, lowStock, outstanding, customerCount: customers.data?.length || 0 };
  }, [invoices.data, expenses.data, products.data, customers.data]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports"
        description="Sales (after credit / debit notes), money received, outstanding, expenses and stock alerts."
        actions={
          <Button asChild variant="outline">
            <Link href="/gst">Open GSTR-1</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Sales', inr(summary.sales)],
          ['Collected', inr(summary.collected)],
          ['Outstanding', inr(summary.pending)],
          ['Expenses', inr(summary.expenseTotal)],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle></CardHeader>
            <CardContent className="text-2xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Party outstanding</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Customer</th><th className="pb-2 text-right">Pending</th></tr></thead>
              <tbody>
                {summary.outstanding.map((r) => (
                  <tr key={r.name} className="border-t">
                    <td className="py-2">
                      <Link className="hover:underline" href={`/history?q=${encodeURIComponent(r.name)}&status=due`}>
                        {r.name}
                      </Link>
                    </td>
                    <td className="py-2 text-right font-medium">{inr(r.pending)}</td>
                  </tr>
                ))}
                {!summary.outstanding.length ? (
                  <tr><td colSpan={2} className="py-6 text-center text-muted-foreground">No pending dues.</td></tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Low stock (≤ 5)</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Product</th><th className="pb-2 text-right">Stock</th></tr></thead>
              <tbody>
                {summary.lowStock.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="py-2">{p.name}</td>
                    <td className="py-2 text-right">{p.stock} {p.uom}</td>
                  </tr>
                ))}
                {!summary.lowStock.length ? (
                  <tr><td colSpan={2} className="py-6 text-center text-muted-foreground">Stock looks healthy.</td></tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
