'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { Printer, X } from 'lucide-react';
import type { Invoice, Quotation, Settings } from '@shared/schema';
import { PrintableInvoice } from '@/components/printable-invoice';
import { Button } from '@/components/ui/button';
import { inr } from '@/lib/utils';

type Doc = Invoice | Quotation;

export function DocumentPreviewModal({
  open,
  onOpenChange,
  doc,
  settings,
  kind,
  onConvertHref,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  doc: Doc | null;
  settings: Settings | null;
  kind: 'invoice' | 'quotation';
  /** When set (open quotations), show Convert — invoice is created only after that flow saves. */
  onConvertHref?: string;
}) {
  const title =
    kind === 'quotation'
      ? (doc as Quotation | null)?.quoteNumber || 'Quotation'
      : (doc as Invoice | null)?.billNumber || 'Invoice';

  const print = () => {
    // Browser print only — nothing is written to the database.
    // Print from a blank-title iframe so the PDF header does not show
    // "12/14/26, 2:58 PM INV/2026-27/0007" (date + document title).
    const sheet = document.querySelector('.print-document');
    if (!sheet) return;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      iframe.remove();
      return;
    }

    const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')]
      .map((el) => el.outerHTML)
      .join('\n');

    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title></title>${styles}
<style>
  @page { margin: 12mm; }
  html, body { margin: 0; background: #fff !important; }
  body { color: #0f172a; }
</style></head><body>${sheet.outerHTML}</body></html>`);
    doc.close();
    // Ensure empty title even if a stylesheet or React set one.
    doc.title = '';

    const cleanup = () => {
      iframe.remove();
    };
    win.addEventListener('afterprint', cleanup);
    // Give styles a tick to apply, then print.
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } finally {
        window.setTimeout(cleanup, 1000);
      }
    }, 50);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 no-print" />
        <Dialog.Content
          className="fixed inset-0 z-50 flex items-stretch justify-center p-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(92vh,920px)] sm:w-[min(96vw,880px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:bg-card sm:shadow-xl"
          aria-describedby={undefined}
        >
          <div className="flex h-full w-full flex-col overflow-hidden bg-card sm:rounded-xl">
            <div className="no-print flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <Dialog.Title className="truncate text-base font-semibold">{title}</Dialog.Title>
                {doc ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {doc.customerName} · {inr(doc.total)} · preview only (not saved as PDF)
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {onConvertHref ? (
                  <Button asChild size="sm">
                    <Link href={onConvertHref} onClick={() => onOpenChange(false)}>
                      Convert to invoice
                    </Link>
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={print} disabled={!doc || !settings}>
                  <Printer className="mr-1.5 h-4 w-4" />
                  Print
                </Button>
                <Dialog.Close asChild>
                  <Button size="sm" variant="ghost" aria-label="Close">
                    <X className="h-4 w-4" />
                  </Button>
                </Dialog.Close>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto bg-muted/40 p-3 sm:p-5 print:bg-white print:p-0">
              {!doc || !settings ? (
                <div className="rounded-lg border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
                  Loading document…
                </div>
              ) : (
                <div className="print-document">
                  <PrintableInvoice doc={doc} settings={settings} kind={kind} />
                </div>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
