'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { JSON_EXPORT_TYPES } from '@shared/schema';
import { classifyGstr1Section, stateCodeFromGstin } from '@shared/gst';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';

export default function JsonExportPage() {
  const year = new Date().getFullYear();
  const [financialYear, setFinancialYear] = useState(`${year - 1}-${String(year).slice(2)}`);
  const [month, setMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [type, setType] = useState<(typeof JSON_EXPORT_TYPES)[number]>('gstr1');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [customer, setCustomer] = useState('');
  const [state, setState] = useState('');
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });

  const filtered = useMemo(() => {
    const sellerState = stateCodeFromGstin(settings.data?.gstin) || settings.data?.state || '';
    return (invoices.data || []).filter((inv) => {
      const d = inv.createdAt.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (customer && !inv.customerName.toLowerCase().includes(customer.toLowerCase()) && !inv.customerGstin.includes(customer)) {
        return false;
      }
      if (state && stateCodeFromGstin(inv.customerGstin) !== state && inv.customerGstin.slice(0, 2) !== state) return false;
      if (type === 'gstr1') return true;
      const section = classifyGstr1Section({
        customerGstin: inv.customerGstin,
        total: inv.total,
        sellerStateCode: sellerState,
        allTaxZero: inv.cgst + inv.sgst + inv.igst === 0,
      });
      if (type === 'b2c') return section === 'b2cs' || section === 'b2cl';
      if (type === 'cdn' || type === 'dbn') return section === 'cdnr' || section === 'cdnur';
      return section === type || type === 'hsn' || type === 'nil' || type === 'exempt' || type === 'nongst' || type === 'sez' || type === 'exp';
    });
  }, [invoices.data, settings.data, from, to, customer, state, type]);

  const load = () => {
    const errs: string[] = [];
    if (!settings.data?.gstin) errs.push('Business GSTIN missing in profile');
    if (!filtered.length) errs.push('No invoices in selection');
    setErrors(errs);
    const payload = {
      gstin: settings.data?.gstin,
      fy: financialYear,
      month,
      type,
      from,
      to,
      version: 'GST3.2.2',
      count: filtered.length,
      invoices: filtered.map((i) => ({
        inum: i.billNumber,
        idt: i.createdAt.slice(0, 10),
        val: i.total,
        pos: stateCodeFromGstin(i.customerGstin) || '97',
        ctin: i.customerGstin || undefined,
      })),
    };
    setPreview(JSON.stringify(payload, null, 2));
    if (!errs.length) toast.success(`Loaded ${filtered.length} invoices`);
    else toast.message('Loaded with validation warnings');
  };

  const download = () => {
    if (!preview) {
      toast.error('Load preview first');
      return;
    }
    if (errors.length && type === 'gstr1') {
      toast.error('Fix validation errors before JSON download');
      return;
    }
    const blob = new Blob([preview], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${type}-${financialYear}-${month}.json`;
    a.click();
  };

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="JSON Export"
        description="GST portal Prepare Offline JSON (GST3.2.2) — invoices only, not e-invoice."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid items-end gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Financial year</Label>
            <Input value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Month</Label>
            <Input value={month} onChange={(e) => setMonth(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <select
              className={nativeSelectClassName}
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
            >
              {JSON_EXPORT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Place of supply</Label>
            <Input value={state} onChange={(e) => setState(e.target.value)} placeholder="State code (optional)" />
          </div>
          <div className="space-y-1.5">
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Customer</Label>
            <Input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Name or GSTIN (optional)" />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button onClick={load}>Load & validate</Button>
            <Button variant="outline" onClick={download}>
              Download
            </Button>
          </div>
          {errors.length ? (
            <ul className="sm:col-span-2 list-disc space-y-1 pl-5 text-sm text-amber-700">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      {preview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="max-h-[420px] overflow-auto rounded-md bg-muted p-3 text-xs">{preview}</pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
