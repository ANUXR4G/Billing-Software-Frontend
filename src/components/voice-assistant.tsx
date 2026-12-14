'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Mic, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { computeLine } from '@shared/gst';
import { addDaysIso, todayIso } from '@shared/bill-number';
import type { InvoiceItem } from '@shared/schema';
import { parseVoiceInvoiceCommand, type VoiceInvoiceDraft } from '@/lib/voice-invoice';
import { inr, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognition(): (new () => SpeechRec) | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceAssistant() {
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [draft, setDraft] = useState<VoiceInvoiceDraft | null>(null);
  const recRef = useRef<SpeechRec | null>(null);

  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list, enabled: open });
  const products = useQuery({ queryKey: ['products'], queryFn: api.products.list, enabled: open });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get, enabled: open });

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const analyze = (text: string) => {
    if (!text.trim() || !customers.data || !products.data) {
      setDraft(null);
      return;
    }
    setDraft(parseVoiceInvoiceCommand(text, customers.data, products.data));
  };

  const close = () => {
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
    setOpen(false);
  };

  const startListening = () => {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      toast.message('Mic not available here — type your request instead.');
      return;
    }
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      const parts: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        parts.push(ev.results[i][0]?.transcript || '');
      }
      const text = parts.join(' ').trim();
      setTranscript(text);
      analyze(text);
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'not-allowed') toast.error('Allow microphone access to use voice');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!draft?.customer || !draft.lines.length || !settings.data) {
        throw new Error('Need a customer and at least one product');
      }
      const items: InvoiceItem[] = draft.lines.map((l) => {
        const calc = computeLine(l.quantity, l.product.price, l.product.gstRate);
        return {
          productId: l.product.id,
          productName: l.product.name,
          hsnCode: l.product.hsnCode,
          quantity: l.quantity,
          price: l.product.price,
          gstRate: l.product.gstRate,
          gstAmount: calc.gstAmount,
          total: calc.total,
          uom: l.product.uom || 'NOS',
        };
      });

      if (draft.wantsQuotation) {
        const quoteNumber = await api.quotations.nextNumber(settings.data.quotePrefix || 'QT');
        return api.quotations.save({
          quoteNumber,
          documentDate: todayIso(),
          customer: draft.customer,
          items,
          discount: 0,
          validUntil: addDaysIso(todayIso(), 15),
          notes: `Created via AI: ${draft.transcript}`,
          settings: settings.data,
        });
      }

      const billNumber = await api.invoices.nextNumber(settings.data.billPrefix || 'INV');
      return api.invoices.save({
        billNumber,
        documentDate: todayIso(),
        customer: draft.customer,
        items,
        discount: 0,
        settings: settings.data,
        paymentStatus: 'pending',
      });
    },
    onSuccess: async (doc) => {
      await qc.invalidateQueries({ queryKey: ['invoices'] });
      await qc.invalidateQueries({ queryKey: ['quotations'] });
      const isQuote = draft?.wantsQuotation;
      toast.success(isQuote ? 'Quotation ready' : 'Invoice ready');
      setTranscript('');
      setDraft(null);
      close();
      router.push(
        isQuote
          ? `/quotations?view=${encodeURIComponent(doc.id)}`
          : `/history?view=${encodeURIComponent(doc.id)}`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const previewTotal = useMemo(() => {
    if (!draft?.lines.length) return 0;
    return draft.lines.reduce(
      (s, l) => s + computeLine(l.quantity, l.product.price, l.product.gstRate).total,
      0,
    );
  }, [draft]);

  const canCreate = Boolean(draft?.customer && draft.lines.length && !create.isPending);
  const hint = draft?.errors[0] || draft?.unmatchedProducts[0]
    ? draft.errors[0] || `Couldn’t find: ${draft.unmatchedProducts.join(', ')}`
    : null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open ? (
        <div className="pointer-events-auto w-[min(100vw-1.5rem,22rem)] overflow-hidden rounded-3xl border border-white/40 bg-white/95 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <div>
              <div className="text-base font-semibold tracking-tight">Ask AI</div>
              <p className="text-xs text-muted-foreground">Invoice by voice or text</p>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 px-4 pb-4">
            <div className="flex flex-col items-center gap-3 py-2">
              <button
                type="button"
                onClick={() => {
                  if (listening) {
                    try {
                      recRef.current?.stop();
                    } catch {
                      /* ignore */
                    }
                    setListening(false);
                    return;
                  }
                  startListening();
                }}
                className={cn(
                  'relative flex h-16 w-16 items-center justify-center rounded-full text-white transition',
                  listening
                    ? 'bg-rose-500 shadow-[0_0_0_8px_rgba(244,63,94,0.18)]'
                    : 'bg-[#5D9BD5] shadow-[0_12px_30px_-10px_rgba(93,155,213,0.8)] hover:scale-105',
                )}
              >
                {listening ? (
                  <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
                ) : null}
                <Mic className="relative h-6 w-6" />
              </button>
              <p className="text-center text-xs text-muted-foreground">
                {listening ? 'Listening…' : 'Tap mic, or type below'}
              </p>
            </div>

            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                analyze(e.target.value);
              }}
              placeholder="Create invoice for Acme, add 2 notebooks…"
              className="w-full resize-none rounded-2xl border border-border/70 bg-muted/40 px-3 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-[#5D9BD5]/focus:bg-background"
            />

            {draft?.customer || draft?.lines.length ? (
              <div className="space-y-2 rounded-2xl bg-muted/50 px-3 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Customer</span>
                  <span className="truncate font-medium">
                    {draft.customer?.name || '—'}
                  </span>
                </div>
                {draft.lines.map((l, i) => (
                  <div key={`${l.product.id}-${i}`} className="flex items-center justify-between gap-2">
                    <span className="truncate text-muted-foreground">
                      {l.quantity} × {l.product.name}
                    </span>
                    <span className="font-medium">
                      {inr(computeLine(l.quantity, l.product.price, l.product.gstRate).total)}
                    </span>
                  </div>
                ))}
                {canCreate ? (
                  <div className="flex items-center justify-between border-t border-border/60 pt-2 font-semibold">
                    <span>Total</span>
                    <span className="text-[#5D9BD5]">{inr(previewTotal)}</span>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Example: “Invoice for Sharma Stores, add 3 steel pipes, create invoice”
              </p>
            )}

            {hint && transcript.trim() ? (
              <p className="text-center text-[11px] text-amber-700 dark:text-amber-300">{hint}</p>
            ) : null}

            <Button
              className="h-11 w-full rounded-2xl bg-[#5D9BD5] text-white hover:bg-[#4d8bc4]"
              disabled={!canCreate}
              onClick={() => create.mutate()}
            >
              {create.isPending
                ? 'Creating…'
                : draft?.wantsQuotation
                  ? 'Create quotation'
                  : 'Create invoice'}
            </Button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(
          'pointer-events-auto flex items-center gap-2 rounded-full border border-white/50 bg-white/95 px-3 py-2 shadow-[0_12px_40px_-16px_rgba(15,23,42,0.5)] backdrop-blur-xl transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-slate-950/95',
          open && 'px-2.5',
        )}
      >
        <span
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-full text-white',
            open ? 'bg-slate-800' : 'bg-[#5D9BD5]',
          )}
        >
          {open ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
        </span>
        {!open ? (
          <span className="pr-2 text-left">
            <span className="block text-sm font-semibold leading-none">AI</span>
            <span className="mt-0.5 block text-[10px] text-muted-foreground">Ask to bill</span>
          </span>
        ) : null}
      </button>
    </div>
  );
}
