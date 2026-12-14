'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GSTR1_SECTIONS, type FilingFrequency } from '@shared/schema';
import { classifyGstr1Section, stateCodeFromGstin } from '@shared/gst';
import { formatPeriodLabel, periodDateRange, recentReturnPeriods } from '@shared/gst-period';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { nativeSelectInlineClassName } from '@/components/ui/input';

export function Gstr1ReturnView() {
  const [frequency, setFrequency] = useState<FilingFrequency>('monthly');
  const [period, setPeriod] = useState(recentReturnPeriods('monthly', 1)[0]);
  const [format, setFormat] = useState<'json' | 'pdf' | 'xlsx'>('json');
  const [drill, setDrill] = useState<string | null>(null);

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const notes = useQuery({ queryKey: ['notes'], queryFn: api.notes.list });

  const periods = recentReturnPeriods(frequency, 18);
  const range = periodDateRange(period, frequency);
  const sellerState = stateCodeFromGstin(settings.data?.gstin) || settings.data?.state || '';

  const inPeriod = useMemo(() => {
    return (invoices.data || []).filter((inv) => {
      const d = inv.createdAt.slice(0, 10);
      return (!range.from || d >= range.from) && (!range.to || d <= range.to);
    });
  }, [invoices.data, range]);

  // Credit / debit notes issued in the period (Table 9B). Credit notes reduce liability, so they count negative.
  const noteRows = useMemo(() => {
    const invByBill = new Map((invoices.data || []).map((i) => [i.billNumber, i]));
    return (notes.data || [])
      .filter((n) => {
        const d = String(n.date || '').slice(0, 10);
        return (!range.from || d >= range.from) && (!range.to || d <= range.to);
      })
      .map((n) => {
        const sign = n.kind === 'debit' ? 1 : -1;
        const gstin = String(n.partyGstin || '').trim();
        const linked = invByBill.get(String(n.againstInvoice || ''));
        const gst = Number(n.gstAmount || 0);
        const noteState = stateCodeFromGstin(gstin);
        // Same place-of-supply rule as the invoice it corrects.
        const inter = linked ? linked.igst > 0 : !!noteState && !!sellerState && noteState !== sellerState;
        return {
          id: String(n.id),
          section: gstin ? 'cdnr' : 'cdnur',
          date: String(n.date || '').slice(0, 10),
          party: String(n.partyName || ''),
          gstin,
          number: `${n.kind === 'debit' ? 'Debit' : 'Credit'} · ${String(n.noteNumber || '')}`,
          taxable: sign * Number(n.taxable || 0),
          igst: inter ? sign * gst : 0,
          cgst: inter ? 0 : (sign * gst) / 2,
          sgst: inter ? 0 : (sign * gst) / 2,
          total: sign * Number(n.total || 0),
        };
      });
  }, [notes.data, invoices.data, range, sellerState]);

  const sections = useMemo(() => {
    const map = new Map<string, { count: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }>();
    for (const s of GSTR1_SECTIONS) {
      map.set(s.id, { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
    }
    for (const inv of inPeriod) {
      const allTaxZero = inv.cgst + inv.sgst + inv.igst === 0;
      const id = classifyGstr1Section({
        customerGstin: inv.customerGstin,
        total: inv.total,
        sellerStateCode: sellerState,
        allTaxZero,
      });
      const cur = map.get(id) || { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
      cur.count += 1;
      cur.taxable += inv.subtotal - inv.discount;
      cur.cgst += inv.cgst;
      cur.sgst += inv.sgst;
      cur.igst += inv.igst;
      cur.total += inv.total;
      map.set(id, cur);
    }
    for (const n of noteRows) {
      const cur = map.get(n.section) || { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
      cur.count += 1;
      cur.taxable += n.taxable;
      cur.cgst += n.cgst;
      cur.sgst += n.sgst;
      cur.igst += n.igst;
      cur.total += n.total;
      map.set(n.section, cur);
    }
    return GSTR1_SECTIONS.map((s) => ({ ...s, ...(map.get(s.id) || { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }) }));
  }, [inPeriod, noteRows, sellerState]);

  // One row shape for the drill-down, whether the section holds invoices or credit / debit notes.
  const drillRows = useMemo(() => {
    if (!drill) return [];
    if (drill === 'cdnr' || drill === 'cdnur') {
      return noteRows
        .filter((n) => n.section === drill)
        .map((n) => ({
          id: n.id,
          date: n.date,
          party: n.party,
          gstin: n.gstin,
          number: n.number,
          taxable: n.taxable,
          tax: n.igst + n.cgst + n.sgst,
          total: n.total,
        }));
    }
    return inPeriod
      .filter((inv) => {
        const allTaxZero = inv.cgst + inv.sgst + inv.igst === 0;
        return (
          classifyGstr1Section({
            customerGstin: inv.customerGstin,
            total: inv.total,
            sellerStateCode: sellerState,
            allTaxZero,
          }) === drill
        );
      })
      .map((r) => ({
        id: r.id,
        date: r.createdAt.slice(0, 10),
        party: r.customerName,
        gstin: r.customerGstin,
        number: r.billNumber,
        taxable: r.subtotal - r.discount,
        tax: r.cgst + r.sgst + r.igst,
        total: r.total,
      }));
  }, [drill, inPeriod, noteRows, sellerState]);

  const download = () => {
    if (format === 'json') {
      const payload = {
        gstin: settings.data?.gstin,
        fp: period,
        version: 'GST3.2.2',
        sections: sections.filter((s) => s.count > 0),
        invoices: inPeriod,
        notes: noteRows,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `gstr1-${period}.json`;
      a.click();
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="GST"
        description="Tally-style GSTR-1 return view."
        actions={
          <div className="flex flex-wrap items-center gap-2">
          <select
            className={nativeSelectInlineClassName}
            value={frequency}
            onChange={(e) => {
              const f = e.target.value as FilingFrequency;
              setFrequency(f);
              setPeriod(recentReturnPeriods(f, 1)[0]);
              setDrill(null);
            }}
          >
            <option value="monthly">monthly</option>
            <option value="quarterly">quarterly</option>
          </select>
          <select
            className={nativeSelectInlineClassName}
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setDrill(null);
            }}
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {formatPeriodLabel(p, frequency)}
              </option>
            ))}
          </select>
          <select
            className={nativeSelectInlineClassName}
            value={format}
            onChange={(e) => setFormat(e.target.value as 'json' | 'pdf' | 'xlsx')}
          >
            <option value="json">json</option>
            <option value="pdf">pdf</option>
            <option value="xlsx">xlsx</option>
          </select>
          <Button onClick={download}>Download</Button>
          </div>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">GSTR-1 · {settings.data?.shopName || 'Business'}</CardTitle>
            <div className="text-sm text-muted-foreground">
              GSTIN {settings.data?.gstin || '—'} · {range.from} → {range.to}
            </div>
          </div>
          <Badge variant="warning">Status Not Filed</Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Total vouchers in period: <strong>{inPeriod.length + noteRows.length}</strong>
            {noteRows.length ? (
              <span className="ml-2 text-amber-900/80">
                ({inPeriod.length} invoices + {noteRows.length} credit/debit notes)
              </span>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Particulars</th>
                  <th className="p-2">Vch Count</th>
                  <th className="p-2 text-right">Taxable</th>
                  <th className="p-2 text-right">IGST</th>
                  <th className="p-2 text-right">CGST</th>
                  <th className="p-2 text-right">SGST</th>
                  <th className="p-2 text-right">Invoice Amt</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <tr
                    key={s.id}
                    className="cursor-pointer border-t hover:bg-muted/40"
                    onClick={() => setDrill(s.id)}
                  >
                    <td className="p-2">{s.label}</td>
                    <td className="p-2">{s.count}</td>
                    <td className="p-2 text-right">{inr(s.taxable)}</td>
                    <td className="p-2 text-right">{inr(s.igst)}</td>
                    <td className="p-2 text-right">{inr(s.cgst)}</td>
                    <td className="p-2 text-right">{inr(s.sgst)}</td>
                    <td className="p-2 text-right">{inr(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {drill ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Voucher register · {GSTR1_SECTIONS.find((s) => s.id === drill)?.label || drill}
            </CardTitle>
            <Button variant="outline" size="sm" onClick={() => setDrill(null)}>
              Back
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="pb-2">Date</th>
                  <th className="pb-2">Particulars</th>
                  <th className="pb-2">GSTIN</th>
                  <th className="pb-2">Vch No.</th>
                  <th className="pb-2 text-right">Taxable</th>
                  <th className="pb-2 text-right">Tax</th>
                  <th className="pb-2 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody>
                {drillRows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="py-2">{r.date}</td>
                    <td className="py-2">{r.party}</td>
                    <td className="py-2">{r.gstin || 'URP'}</td>
                    <td className="py-2">{r.number}</td>
                    <td className="py-2 text-right">{inr(r.taxable)}</td>
                    <td className="py-2 text-right">{inr(r.tax)}</td>
                    <td className="py-2 text-right">{inr(r.total)}</td>
                  </tr>
                ))}
                {!drillRows.length ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-muted-foreground">
                      No vouchers in this section.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
