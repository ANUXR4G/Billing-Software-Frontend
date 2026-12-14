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
import { Badge } from '@/components/ui/badge';

export default function PurchasesPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['purchases'], queryFn: api.purchases.list });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    id: '',
    date: todayIso(),
    supplierName: '',
    supplierGstin: '',
    invoiceNumber: '',
    amount: 0,
    tax: 0,
    paymentStatus: 'Unpaid',
    note: '',
  });

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return (data || []).filter((p) => `${p.supplierName || ''} ${p.invoiceNumber || ''} ${p.supplierGstin || ''}`.toLowerCase().includes(q));
  }, [data, search]);

  const save = useMutation({
    mutationFn: () => {
      if (!form.supplierName.trim() || !form.invoiceNumber.trim()) throw new Error('Supplier and invoice number required');
      const taxable = Number(form.amount) || 0;
      const tax = Number(form.tax) || 0;
      return api.purchases.save({
        id: form.id || uid('pur'),
        date: form.date,
        supplierName: form.supplierName.trim(),
        supplierGstin: form.supplierGstin.trim().toUpperCase(),
        invoiceNumber: form.invoiceNumber.trim(),
        paymentStatus: form.paymentStatus,
        note: form.note,
        items: [{ name: 'Purchase', hsn: '', quantity: 1, rate: taxable, taxPercent: taxable ? (tax / taxable) * 100 : 0 }],
        totals: { taxable, tax, total: taxable + tax },
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['purchases'] });
      toast.success('Purchase saved');
      setForm({ id: '', date: todayIso(), supplierName: '', supplierGstin: '', invoiceNumber: '', amount: 0, tax: 0, paymentStatus: 'Unpaid', note: '' });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.purchases.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['purchases'] });
      toast.success('Deleted');
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Purchases" description="Supplier bills for ITC and stock purchases." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">{form.id ? 'Edit purchase' : 'Add purchase'}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Supplier</Label><Input value={form.supplierName} onChange={(e) => setForm({ ...form, supplierName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Supplier GSTIN</Label><Input value={form.supplierGstin} onChange={(e) => setForm({ ...form, supplierGstin: e.target.value.toUpperCase() })} /></div>
            <div className="space-y-1.5"><Label>Invoice no.</Label><Input value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5"><Label>Taxable</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} /></div>
              <div className="space-y-1.5"><Label>Tax</Label><Input type="number" value={form.tax} onChange={(e) => setForm({ ...form, tax: Number(e.target.value) })} /></div>
            </div>
            <div className="space-y-1.5">
              <Label>Payment</Label>
              <select className={nativeSelectClassName} value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}>
                <option>Unpaid</option><option>Partial</option><option>Paid</option>
              </select>
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save purchase</Button>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Purchase bills</CardTitle>
            <Input className="w-full shrink-0 sm:w-52" placeholder="Search supplier / invoice" value={search} onChange={(e) => setSearch(e.target.value)} />
          </CardHeader>
          <CardContent>
            {isLoading ? <div className="text-sm text-muted-foreground">Loading…</div> : rows.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground"><tr><th className="pb-2">Date</th><th className="pb-2">Supplier</th><th className="pb-2">Invoice</th><th className="pb-2">Status</th><th className="pb-2 text-right">Total</th><th className="pb-2" /></tr></thead>
                <tbody>
                  {rows.map((p) => {
                    const totals = (p.totals as { total?: number; taxable?: number; tax?: number }) || {};
                    const total = Number(totals.total ?? (Number(totals.taxable || 0) + Number(totals.tax || 0)));
                    return (
                      <tr key={String(p.id)} className="border-t">
                        <td className="py-2">{String(p.date || '').slice(0, 10)}</td>
                        <td className="py-2">
                          <div className="font-medium">{String(p.supplierName || '')}</div>
                          <div className="text-xs text-muted-foreground">{String(p.supplierGstin || '')}</div>
                        </td>
                        <td className="py-2">{String(p.invoiceNumber || '')}</td>
                        <td className="py-2"><Badge variant="secondary">{String(p.paymentStatus || 'Unpaid')}</Badge></td>
                        <td className="py-2 text-right">{inr(total)}</td>
                        <td className="py-2 text-right">
                          <Button size="sm" variant="outline" onClick={() => setForm({
                            id: String(p.id),
                            date: String(p.date || todayIso()).slice(0, 10),
                            supplierName: String(p.supplierName || ''),
                            supplierGstin: String(p.supplierGstin || ''),
                            invoiceNumber: String(p.invoiceNumber || ''),
                            amount: Number(totals.taxable || 0),
                            tax: Number(totals.tax || 0),
                            paymentStatus: String(p.paymentStatus || 'Unpaid'),
                            note: String(p.note || ''),
                          })}>Edit</Button>{' '}
                          <Button size="sm" variant="destructive" onClick={() => del.mutate(String(p.id))}>Delete</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : <EmptyState title="No purchases" description="Record supplier invoices to claim ITC." />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
