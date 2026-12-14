'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Invoice, InvoiceTemplate, Settings } from '@shared/schema';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TemplateDesignPicker } from '@/components/template-design-picker';
import { PrintableInvoice } from '@/components/printable-invoice';

const SAMPLE_PREVIEW: Invoice = {
  id: 'preview',
  billNumber: 'INV-PREVIEW',
  customerId: 'preview-customer',
  customerName: 'Acme Traders',
  customerAddress: '12 Market Road\nBengaluru, KA',
  customerGstin: '29AAAAA0000A1Z5',
  createdAt: new Date().toISOString(),
  paymentStatus: 'pending',
  paymentState: 'unpaid',
  amountPaid: 0,
  balanceDue: 1180,
  overpaid: 0,
  creditNoteTotal: 0,
  debitNoteTotal: 0,
  items: [
    {
      productId: 'p1',
      productName: 'Consulting Service',
      hsnCode: '998314',
      quantity: 1,
      price: 1000,
      gstRate: 18,
      uom: 'NOS',
      gstAmount: 180,
      total: 1180,
    },
  ],
  subtotal: 1000,
  discount: 0,
  cgst: 90,
  sgst: 90,
  igst: 0,
  roundOff: 0,
  total: 1180,
  gstBreakup: [{ gstRate: 18, taxableValue: 1000, cgst: 90, sgst: 90, igst: 0, totalTax: 180 }],
};

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const [form, setForm] = useState<Settings | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: () => api.settings.save(form!),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Settings saved');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!form) return <div className="text-sm text-muted-foreground">Loading settings…</div>;

  return (
    <div className="w-full space-y-6">
      <PageHeader title="Settings" description="Numbering and print templates." />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Business profile</CardTitle>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/profile">Open Business Profile</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Numbering</CardTitle>
        </CardHeader>
        <CardContent className="grid items-end gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Bill prefix</Label>
            <Input value={form.billPrefix} onChange={(e) => setForm({ ...form, billPrefix: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Next bill number</Label>
            <Input
              type="number"
              min={1}
              value={form.nextBillNumber}
              onChange={(e) => setForm({ ...form, nextBillNumber: Number(e.target.value) || 1 })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Quote prefix</Label>
            <Input value={form.quotePrefix} onChange={(e) => setForm({ ...form, quotePrefix: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Next quote number</Label>
            <Input
              type="number"
              min={1}
              value={form.nextQuoteNumber}
              onChange={(e) => setForm({ ...form, nextQuoteNumber: Number(e.target.value) || 1 })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Template design</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <TemplateDesignPicker
            value={form.invoiceTemplate}
            color={form.invoiceColor}
            onChange={(invoiceTemplate: InvoiceTemplate) => setForm({ ...form, invoiceTemplate })}
          />

          <div className="max-w-sm space-y-1.5">
            <Label>Accent color</Label>
            <div className="flex items-center gap-3">
              <Input
                type="color"
                className="h-11 w-14 shrink-0 cursor-pointer p-1"
                value={form.invoiceColor}
                onChange={(e) => setForm({ ...form, invoiceColor: e.target.value })}
              />
              <Input
                value={form.invoiceColor}
                onChange={(e) => setForm({ ...form, invoiceColor: e.target.value })}
                className="font-mono uppercase"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">Live preview</div>
            <div className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-4">
              <PrintableInvoice doc={SAMPLE_PREVIEW} settings={form} kind="invoice" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data management &amp; migration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Export / import JSON backups, move to another PC, restore ZIP backups, and open data
            folders live under <strong>Control Panel</strong> (Operations).
          </p>
          <Button asChild variant="outline">
            <Link href="/control-panel">Open Control Panel → Migration</Link>
          </Button>
        </CardContent>
      </Card>

      <Button onClick={() => save.mutate()} disabled={save.isPending}>
        Save settings
      </Button>
    </div>
  );
}
