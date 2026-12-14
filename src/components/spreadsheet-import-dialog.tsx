'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { toast } from 'sonner';
import { downloadText, parseCsv, rowsToObjects, toCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';

type Kind = 'products' | 'invoices';

const TEMPLATES: Record<Kind, { headers: string[]; sample: (string | number)[][]; filename: string }> = {
  products: {
    filename: 'products-import-template.csv',
    headers: ['name', 'hsn', 'gst_rate', 'price', 'stock', 'uom'],
    sample: [
      ['Sample Widget', '8471', 18, 999, 10, 'NOS'],
      ['Consulting Hour', '998314', 18, 1500, 0, 'NOS'],
    ],
  },
  invoices: {
    filename: 'invoices-import-template.csv',
    headers: [
      'bill_number',
      'date',
      'customer_name',
      'customer_gstin',
      'customer_address',
      'product_name',
      'hsn',
      'qty',
      'price',
      'gst_rate',
      'discount',
    ],
    sample: [
      ['INV0001', '2026-04-01', 'Acme Traders', '29ABCDE1234F1Z5', 'Bengaluru', 'Widget', '8471', 2, 500, 18, 0],
    ],
  },
};

export function SpreadsheetImportDialog({
  open,
  onOpenChange,
  kind,
  onImport,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  kind: Kind;
  onImport: (rows: Record<string, string>[]) => Promise<{ ok: number; failed: number }>;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Record<string, string>[]>([]);

  const downloadTemplate = () => {
    const t = TEMPLATES[kind];
    downloadText(t.filename, toCsv(t.headers, t.sample));
  };

  const onFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const rows = rowsToObjects(parseCsv(text));
    setPreview(rows.slice(0, 5));
    if (!rows.length) {
      toast.error('No data rows found');
      return;
    }
    setBusy(true);
    try {
      const result = await onImport(rows);
      toast.success(`Imported ${result.ok} row(s)${result.failed ? `, ${result.failed} failed` : ''}`);
      onOpenChange(false);
      setPreview([]);
    } catch (e) {
      toast.error((e as Error).message || 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-lg">
          <Dialog.Title className="text-lg font-semibold">
            Import {kind === 'products' ? 'products' : 'invoices'} (CSV)
          </Dialog.Title>
          <p className="mt-1 text-sm text-muted-foreground">
            Download the template, fill rows in Excel/Sheets, then upload the CSV.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={downloadTemplate}>
              Download template
            </Button>
            <label className="inline-flex h-10 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
              {busy ? 'Importing…' : 'Upload CSV'}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                disabled={busy}
                onChange={(e) => onFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          {preview.length ? (
            <pre className="mt-4 max-h-40 overflow-auto rounded-md bg-muted p-2 text-[11px]">
              {JSON.stringify(preview, null, 2)}
            </pre>
          ) : null}
          <div className="mt-4 flex justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
