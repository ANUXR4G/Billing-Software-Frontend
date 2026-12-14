'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { inr, uid } from '@/lib/utils';
import { todayIso } from '@shared/bill-number';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const CATEGORIES = [
  'Office Rent', 'Utilities', 'Internet & Phone', 'Software & Tools', 'Travel',
  'Meals & Entertainment', 'Office Supplies', 'Salary & Wages', 'Professional Fees',
  'Insurance', 'Marketing & Ads', 'Raw Materials', 'Shipping & Courier',
  'Repairs & Maintenance', 'Bank Charges', 'GST Paid', 'Asset Purchase', 'Personal / Drawings', 'Other',
];
const PAYMENT_MODES = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card', 'Other'];

export default function ExpensesPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['expenses'], queryFn: api.expenses.list });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    id: '',
    date: todayIso(),
    description: '',
    category: 'Other',
    amount: 0,
    gstAmount: 0,
    vendorName: '',
    paymentMode: 'UPI',
  });

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (data || []).filter((e) => {
      const hay = `${e.description || ''} ${e.category || ''} ${e.vendorName || ''}`.toLowerCase();
      return !q || hay.includes(q);
    });
  }, [data, search]);

  const total = rows.reduce((s, e) => s + Number(e.amount || 0), 0);

  const save = useMutation({
    mutationFn: () => {
      if (!form.description.trim()) throw new Error('Description required');
      return api.expenses.save({
        id: form.id || uid('exp'),
        date: form.date,
        description: form.description.trim(),
        category: form.category,
        amount: Number(form.amount) || 0,
        gstAmount: Number(form.gstAmount) || 0,
        vendorName: form.vendorName,
        paymentMode: form.paymentMode,
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['expenses'] });
      toast.success('Expense saved');
      setForm({ id: '', date: todayIso(), description: '', category: 'Other', amount: 0, gstAmount: 0, vendorName: '', paymentMode: 'UPI' });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.expenses.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['expenses'] });
      toast.success('Expense deleted');
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Expenses" description="Track business spend with GST paid for ITC." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">{form.id ? 'Edit expense' : 'Add expense'}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <select className={nativeSelectClassName} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1.5"><Label>Amount</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} /></div>
              <div className="space-y-1.5"><Label>GST paid</Label><Input type="number" value={form.gstAmount} onChange={(e) => setForm({ ...form, gstAmount: Number(e.target.value) })} /></div>
            </div>
            <div className="space-y-1.5"><Label>Vendor</Label><Input value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>Payment mode</Label>
              <select className={nativeSelectClassName} value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}>
                {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>{form.id ? 'Update' : 'Add expense'}</Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Records · {inr(total)}</CardTitle>
            <Input className="w-full shrink-0 sm:w-52" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </CardHeader>
          <CardContent>
            {isLoading ? <div className="text-sm text-muted-foreground">Loading…</div> : rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Date</th><th className="pb-2">Description</th><th className="pb-2">Category</th><th className="pb-2 text-right">Amount</th><th className="pb-2" /></tr></thead>
                  <tbody>
                    {rows.map((e) => (
                      <tr key={String(e.id)} className="border-t">
                        <td className="py-2">{String(e.date || '').slice(0, 10)}</td>
                        <td className="py-2">{String(e.description || '')}</td>
                        <td className="py-2">{String(e.category || '')}</td>
                        <td className="py-2 text-right">{inr(Number(e.amount || 0))}</td>
                        <td className="py-2 text-right">
                          <Button size="sm" variant="outline" onClick={() => setForm({
                            id: String(e.id),
                            date: String(e.date || todayIso()).slice(0, 10),
                            description: String(e.description || ''),
                            category: String(e.category || 'Other'),
                            amount: Number(e.amount || 0),
                            gstAmount: Number(e.gstAmount || 0),
                            vendorName: String(e.vendorName || ''),
                            paymentMode: String(e.paymentMode || 'UPI'),
                          })}>Edit</Button>{' '}
                          <Button size="sm" variant="destructive" onClick={() => del.mutate(String(e.id))}>Delete</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No expenses yet" description="Add office rent, tools, travel and other business costs." />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
