'use client';

import type { Invoice, Quotation, Settings } from '@shared/schema';
import { amountInWords } from '@shared/gst';
import { inr } from '@/lib/utils';
import { cn } from '@/lib/utils';

type Doc = Invoice | (Quotation & { billNumber?: string; poNumber?: string; poDate?: string; paymentStatus?: string });

export function PrintableInvoice({
  doc,
  settings,
  kind = 'invoice',
}: {
  doc: Doc;
  settings: Settings;
  kind?: 'invoice' | 'quotation';
}) {
  const number = 'billNumber' in doc && doc.billNumber ? doc.billNumber : (doc as Quotation).quoteNumber;
  const color = settings.invoiceTemplate ? settings.invoiceColor || '#5D9BD5' : '#5D9BD5';
  const template = settings.invoiceTemplate || 'classic';

  return (
    <div
      className={cn(
        'mx-auto max-w-3xl bg-white text-slate-900 shadow-sm print:shadow-none',
        template === 'minimal' && 'border-0',
        template === 'modern' && 'overflow-hidden rounded-2xl border',
        template === 'corporate' && 'border-2',
        template === 'classic' && 'border',
      )}
      style={template === 'corporate' ? { borderColor: color } : undefined}
    >
      <div
        className={cn('px-8 py-6', template === 'modern' && 'text-white')}
        style={template === 'modern' ? { background: color } : { borderBottom: `3px solid ${color}` }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {settings.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logo} alt="" className="h-12 w-12 rounded object-contain bg-white/80 p-0.5" />
            ) : null}
            <div>
              <div className="text-xl font-bold">{settings.shopName || 'Business'}</div>
              <div className={cn('mt-1 text-sm whitespace-pre-line', template === 'modern' ? 'text-white/90' : 'text-slate-600')}>
                {settings.address}
              </div>
              <div className={cn('mt-1 text-sm', template === 'modern' ? 'text-white/90' : 'text-slate-600')}>
                GSTIN: {settings.gstin || '—'}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold uppercase tracking-wide">
              {kind === 'invoice' ? 'Tax Invoice' : 'Quotation'}
            </div>
            <div className="mt-1 text-sm font-medium">{number}</div>
            <div className="text-sm opacity-80">{String(doc.createdAt).slice(0, 10)}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 px-8 py-5 sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bill to</div>
          <div className="mt-1 font-medium">{doc.customerName}</div>
          <div className="text-sm text-slate-600 whitespace-pre-line">{doc.customerAddress || '—'}</div>
          <div className="text-sm text-slate-600">GSTIN: {doc.customerGstin || 'Unregistered'}</div>
        </div>
        <div className="text-sm sm:text-right">
          {'poNumber' in doc && doc.poNumber ? <div>PO: {doc.poNumber}</div> : null}
          {'poDate' in doc && doc.poDate ? <div>PO date: {doc.poDate}</div> : null}
          {'validUntil' in doc ? <div>Valid until: {(doc as Quotation).validUntil}</div> : null}
          {'paymentState' in doc && doc.paymentState ? (
            <div>
              Payment:{' '}
              {doc.paymentState === 'paid'
                ? 'Paid'
                : doc.paymentState === 'partial'
                  ? `Partly paid · balance ${inr(doc.balanceDue)}`
                  : 'Unpaid'}
            </div>
          ) : null}
        </div>
      </div>

      <div className="px-8 pb-4">
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-[36%]" />
            <col className="w-[12%]" />
            <col className="w-[10%]" />
            <col className="w-[16%]" />
            <col className="w-[10%]" />
            <col className="w-[16%]" />
          </colgroup>
          <thead>
            <tr style={{ background: `${color}18` }}>
              <th className="p-2 text-left font-semibold">Item</th>
              <th className="p-2 text-left font-semibold">HSN</th>
              <th className="p-2 text-right font-semibold">Qty</th>
              <th className="p-2 text-right font-semibold">Rate</th>
              <th className="p-2 text-right font-semibold">GST%</th>
              <th className="p-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((it, i) => (
              <tr key={i} className="border-t align-middle">
                <td className="p-2">{it.productName}</td>
                <td className="p-2 whitespace-nowrap">{it.hsnCode}</td>
                <td className="p-2 text-right whitespace-nowrap tabular-nums">
                  {it.quantity} {it.uom || ''}
                </td>
                <td className="p-2 text-right whitespace-nowrap tabular-nums">{inr(it.price)}</td>
                <td className="p-2 text-right whitespace-nowrap tabular-nums">{it.gstRate}%</td>
                <td className="p-2 text-right whitespace-nowrap tabular-nums">{inr(it.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 px-8 pb-8 sm:grid-cols-2">
        <div className="text-sm text-slate-600">
          <div className="font-medium text-slate-800">Amount in words</div>
          <div>{amountInWords(doc.total)}</div>
          {settings.terms ? (
            <div className="mt-4">
              <div className="font-medium text-slate-800">Terms</div>
              <div className="whitespace-pre-line">{settings.terms}</div>
            </div>
          ) : null}
          {'notes' in doc && (doc as Quotation).notes ? (
            <div className="mt-3 whitespace-pre-line">{(doc as Quotation).notes}</div>
          ) : null}
        </div>
        <div className="rounded-lg border p-3 text-sm">
          <Row label="Subtotal" value={inr(doc.subtotal)} />
          <Row label="Discount" value={`-${inr(doc.discount)}`} />
          <Row label="CGST" value={inr(doc.cgst)} />
          <Row label="SGST" value={inr(doc.sgst)} />
          <Row label="IGST" value={inr(doc.igst)} />
          <Row label="Round off" value={inr(doc.roundOff)} />
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t pt-2 text-base font-semibold" style={{ color }}>
            <span>Total</span>
            <span className="tabular-nums whitespace-nowrap">{inr(doc.total)}</span>
          </div>
        </div>
      </div>

      {(settings.bankName || settings.accountNumber) && (
        <div className="border-t px-8 py-4 text-sm text-slate-600">
          <div className="font-medium text-slate-800">Bank details</div>
          <div>
            {settings.bankName} · A/C {settings.accountNumber} · IFSC {settings.ifsc}
            {settings.bankBranch ? ` · ${settings.bankBranch}` : ''}
          </div>
        </div>
      )}

      <div className="flex items-end justify-between gap-6 border-t px-8 py-5">
        <div className="text-xs text-slate-500">
          {settings.phone ? <div>Phone: {settings.phone}</div> : null}
          {settings.email ? <div>Email: {settings.email}</div> : null}
          <div className="mt-2">This is a computer-generated document.</div>
        </div>
        <div className="min-w-[140px] text-center">
          {settings.signature ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.signature}
              alt="Signature"
              className="mx-auto mb-1 h-14 max-w-[160px] object-contain"
            />
          ) : (
            <div className="mb-8" />
          )}
          <div className="border-t border-slate-300 pt-1 text-xs font-medium text-slate-700">
            Authorised signatory
          </div>
          <div className="text-[11px] text-slate-500">{settings.shopName || settings.legalName}</div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-0.5">
      <span className="text-slate-500">{label}</span>
      <span className="tabular-nums whitespace-nowrap text-right">{value}</span>
    </div>
  );
}
