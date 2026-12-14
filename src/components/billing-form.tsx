'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import type { BillingDraft, Customer, InvoiceItem, Product } from '@shared/schema';
import { DRAFT_KEYS } from '@shared/schema';
import { computeLine, computeTotals, stateCodeFromGstin } from '@shared/gst';
import { addDaysIso, todayIso } from '@shared/bill-number';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateCustomerDialog } from '@/components/create-customer-dialog';
import { CreateProductDialog } from '@/components/create-product-dialog';
import { PAYMENT_MODES, refreshLedger } from '@/components/record-payment-dialog';

type Kind = 'invoice' | 'quotation';

export function BillingForm({
  kind,
  documentId,
  quotationId,
  initialCustomerId,
}: {
  kind: Kind;
  documentId?: string;
  quotationId?: string;
  initialCustomerId?: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const products = useQuery({ queryKey: ['products'], queryFn: api.products.list });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discount, setDiscount] = useState(0);
  // Optional money received when the invoice is created (new invoices only, never on edit).
  const [receivedNow, setReceivedNow] = useState('');
  const [receivedMode, setReceivedMode] = useState(PAYMENT_MODES[0]);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [documentDate, setDocumentDate] = useState(todayIso());
  const [validUntil, setValidUntil] = useState(addDaysIso(todayIso(), 15));
  const [notes, setNotes] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billNumberTouched, setBillNumberTouched] = useState(false);
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerFilter, setCustomerFilter] = useState('');

  const isEdit = Boolean(documentId);
  const draftKey = kind === 'invoice' ? DRAFT_KEYS.invoice : DRAFT_KEYS.quotation;
  const persistDraft = !isEdit && !quotationId;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (documentId) {
        const doc =
          kind === 'invoice'
            ? await api.invoices.get(documentId)
            : await api.quotations.get(documentId);
        if (cancelled) return;
        if (kind === 'invoice') {
          const inv = doc as Awaited<ReturnType<typeof api.invoices.get>>;
          setBillNumber(inv.billNumber);
          setSelectedCustomerId(inv.customerId);
          setItems(inv.items);
          setDiscount(inv.discount);
          setDocumentDate(inv.createdAt.slice(0, 10));
          setPoNumber(inv.poNumber || '');
          setPoDate(inv.poDate || '');
        } else {
          const q = doc as Awaited<ReturnType<typeof api.quotations.get>>;
          setBillNumber(q.quoteNumber);
          setSelectedCustomerId(q.customerId);
          setItems(q.items);
          setDiscount(q.discount);
          setDocumentDate(q.createdAt.slice(0, 10));
          setValidUntil(q.validUntil);
          setNotes(q.notes);
        }
        setBillNumberTouched(true);
        setHydrated(true);
        return;
      }

      if (quotationId) {
        const q = await api.quotations.get(quotationId);
        if (cancelled) return;
        setSelectedCustomerId(q.customerId);
        setItems(q.items);
        setDiscount(q.discount);
        setNotes(q.notes ? `Converted from ${q.quoteNumber}\n${q.notes}` : `Converted from ${q.quoteNumber}`);
        setHydrated(true);
        return;
      }

      if (persistDraft) {
        try {
          const raw = localStorage.getItem(draftKey);
          if (raw) {
            const d = JSON.parse(raw) as BillingDraft;
            setSelectedCustomerId(initialCustomerId || d.selectedCustomerId || '');
            setDiscount(d.discount || 0);
            setItems(d.items || []);
            setSelectedProductId(d.selectedProductId || '');
            setQuantity(d.quantity || 1);
            setUnitPrice(d.unitPrice || 0);
            setDocumentDate(d.documentDate || todayIso());
            setValidUntil(d.validUntil || addDaysIso(todayIso(), 15));
            setNotes(d.notes || '');
            setBillNumber(d.billNumber || '');
            setBillNumberTouched(Boolean(d.billNumberTouched));
            setPoNumber(d.poNumber || '');
            setPoDate(d.poDate || '');
          } else if (initialCustomerId) {
            setSelectedCustomerId(initialCustomerId);
          }
        } catch {
          if (initialCustomerId) setSelectedCustomerId(initialCustomerId);
        }
      } else if (initialCustomerId) {
        setSelectedCustomerId(initialCustomerId);
      }
      setHydrated(true);
    })().catch((e) => toast.error(e.message || 'Failed to load document'));
    return () => {
      cancelled = true;
    };
  }, [documentId, quotationId, kind, draftKey, persistDraft, initialCustomerId]);

  useEffect(() => {
    if (!hydrated || billNumberTouched || !settings.data) return;
    (async () => {
      const prefix = kind === 'invoice' ? settings.data.billPrefix || 'INV' : settings.data.quotePrefix || 'QT';
      const next =
        kind === 'invoice' ? await api.invoices.nextNumber(prefix) : await api.quotations.nextNumber(prefix);
      setBillNumber(next);
    })().catch(() => undefined);
  }, [hydrated, settings.data, kind, billNumberTouched]);

  useEffect(() => {
    if (!hydrated || !persistDraft) return;
    const draft: BillingDraft = {
      selectedCustomerId,
      discount,
      items,
      selectedProductId,
      quantity,
      unitPrice,
      documentDate,
      validUntil,
      notes,
      billNumber,
      billNumberTouched,
      poNumber,
      poDate,
    };
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [
    hydrated,
    persistDraft,
    draftKey,
    selectedCustomerId,
    discount,
    items,
    selectedProductId,
    quantity,
    unitPrice,
    documentDate,
    validUntil,
    notes,
    billNumber,
    billNumberTouched,
    poNumber,
    poDate,
  ]);

  const customer = useMemo(
    () => (customers.data || []).find((c) => c.id === selectedCustomerId) || null,
    [customers.data, selectedCustomerId],
  );

  const filteredCustomers = useMemo(() => {
    const list = customers.data || [];
    const q = customerFilter.trim().toLowerCase();
    if (!q) return list;
    const matched = list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.gstin || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q),
    );
    // Keep the currently selected customer visible even if filter excludes them.
    if (selectedCustomerId && !matched.some((c) => c.id === selectedCustomerId)) {
      const selected = list.find((c) => c.id === selectedCustomerId);
      if (selected) return [selected, ...matched];
    }
    return matched;
  }, [customers.data, customerFilter, selectedCustomerId]);

  const sellerStateCode = stateCodeFromGstin(settings.data?.gstin) || settings.data?.state || '';
  const totals = useMemo(
    () => computeTotals(items, discount, sellerStateCode, customer?.gstin),
    [items, discount, sellerStateCode, customer?.gstin],
  );

  useEffect(() => {
    const p = (products.data || []).find((x) => x.id === selectedProductId);
    if (p) setUnitPrice(p.price);
  }, [selectedProductId, products.data]);

  const addItem = () => {
    const p = (products.data || []).find((x) => x.id === selectedProductId);
    if (!p) {
      toast.error('Select a product');
      return;
    }
    const qty = Math.max(1, Number(quantity) || 1);
    const price = Number(unitPrice);
    const { gstAmount, total } = computeLine(qty, price, p.gstRate);
    setItems((prev) => [
      ...prev,
      {
        productId: p.id,
        productName: p.name,
        hsnCode: p.hsnCode,
        quantity: qty,
        uom: p.uom,
        price,
        gstRate: p.gstRate,
        gstAmount,
        total,
      },
    ]);
    setQuantity(1);
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!customer) throw new Error('Select a customer');
      if (!items.length) throw new Error('Add at least one line item');
      if (!billNumber.trim()) throw new Error('Document number required');
      if (!settings.data) throw new Error('Settings not loaded');

      if (kind === 'invoice') {
        const saved = await api.invoices.save({
          id: documentId,
          billNumber: billNumber.trim(),
          documentDate,
          customer,
          items,
          discount,
          poNumber,
          poDate,
          settings: settings.data,
        });
        if (quotationId) {
          try {
            await api.quotations.markInvoiced(quotationId, saved.id);
          } catch {
            /* non-fatal */
          }
        }
        return saved;
      }
      return api.quotations.save({
        id: documentId,
        quoteNumber: billNumber.trim(),
        documentDate,
        customer,
        items,
        discount,
        validUntil,
        notes,
        settings: settings.data,
      });
    },
    onSuccess: async (saved) => {
      if (persistDraft) localStorage.removeItem(draftKey);
      let receiptFailed = false;
      const received = Number(receivedNow) || 0;
      if (kind === 'invoice' && !isEdit && received > 0 && 'billNumber' in saved) {
        try {
          await api.invoices.recordPayment(saved, {
            amount: received,
            paymentMode: receivedMode,
            note: 'Received at billing',
          });
        } catch {
          receiptFailed = true;
        }
      }
      await refreshLedger(qc);
      await qc.invalidateQueries({ queryKey: ['quotations'] });
      if (receiptFailed) {
        toast.warning('Invoice saved, but the receipt failed. Record it from Invoice History.');
        router.push('/history');
        return;
      }
      toast.success(
        kind === 'invoice'
          ? quotationId
            ? 'Invoice saved · quotation marked invoiced'
            : received > 0
              ? `Invoice saved · ${received} recorded as received`
              : 'Invoice saved'
          : 'Quotation saved',
      );
      router.push(kind === 'invoice' ? '/history' : '/quotations');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title={
          isEdit
            ? kind === 'invoice'
              ? 'Edit Invoice'
              : 'Edit Quotation'
            : kind === 'invoice'
              ? 'New Invoice'
              : 'Quotation Maker'
        }
        description={
          kind === 'quotation'
            ? 'Create a quote, then convert it to a tax invoice when the customer accepts.'
            : 'Tax split uses seller GSTIN state vs buyer GSTIN (IGST vs CGST/SGST).'
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={kind === 'invoice' ? '/history' : '/quotations'}>
                {kind === 'invoice' ? 'Invoice History' : 'Quotation History'}
              </Link>
            </Button>
            <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving…' : kind === 'quotation' ? 'Save quotation' : 'Save'}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Document</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>{kind === 'invoice' ? 'Bill number' : 'Quote number'}</Label>
              <Input
                value={billNumber}
                maxLength={40}
                onChange={(e) => {
                  setBillNumber(e.target.value);
                  setBillNumberTouched(true);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} />
            </div>
            {kind === 'invoice' && !isEdit ? (
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="space-y-1.5">
                  <Label>Received now (₹, optional)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={receivedNow}
                    onChange={(e) => setReceivedNow(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Payment mode</Label>
                  <select
                    className={nativeSelectClassName}
                    value={receivedMode}
                    onChange={(e) => setReceivedMode(e.target.value)}
                    disabled={!(Number(receivedNow) > 0)}
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
            {kind === 'invoice' ? (
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="space-y-1.5">
                  <Label>PO number</Label>
                  <Input value={poNumber} maxLength={40} onChange={(e) => setPoNumber(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>PO date</Label>
                  <Input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} />
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>Valid until</Label>
                  <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Notes</Label>
                  <Textarea value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="text-base">Customer</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => setCustomerOpen(true)}>
              <Plus className="h-4 w-4" /> Add customer
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Search / select customer</Label>
              <Input
                placeholder="Filter by name, GSTIN, phone…"
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
              />
              <select
                className={nativeSelectClassName}
                value={selectedCustomerId}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setCustomerOpen(true);
                    return;
                  }
                  setSelectedCustomerId(e.target.value);
                }}
              >
                <option value="">Choose…</option>
                <option value="__add__">+ Add new customer</option>
                {filteredCustomers.map((c: Customer) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.gstin ? `(${c.gstin})` : '(B2C)'}
                  </option>
                ))}
              </select>
              {customers.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading customers…</p>
              ) : !(customers.data || []).length ? (
                <p className="text-xs text-muted-foreground">
                  No customers yet — click <span className="font-medium">Add customer</span> to create one.
                </p>
              ) : customerFilter.trim() && !filteredCustomers.length ? (
                <p className="text-xs text-muted-foreground">No matches. Clear the filter or add a new customer.</p>
              ) : null}
            </div>
            {customer ? (
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <div className="font-medium">{customer.name}</div>
                <div className="text-muted-foreground">{customer.address || '—'}</div>
                <div className="text-muted-foreground">GSTIN: {customer.gstin || 'Unregistered'}</div>
                {(customer.phone || customer.email) && (
                  <div className="text-muted-foreground">
                    {[customer.phone, customer.email].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Line items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid items-end gap-3 md:grid-cols-5">
            <div className="md:col-span-2 space-y-1.5">
              <Label>Product</Label>
              <div className="flex gap-2">
                <select
                  className={nativeSelectClassName}
                  value={selectedProductId}
                  onChange={(e) => {
                    if (e.target.value === '__add__') {
                      setProductOpen(true);
                      return;
                    }
                    setSelectedProductId(e.target.value);
                  }}
                >
                  <option value="">Choose…</option>
                  <option value="__add__">+ Add product</option>
                  {(products.data || []).map((p: Product) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.hsnCode} · {p.gstRate}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Qty</Label>
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label>Unit price</Label>
              <Input type="number" min={0} step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} />
            </div>
            <div className="flex items-end">
              <Button type="button" className="w-full" onClick={addItem}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Product</th>
                  <th className="p-2">HSN</th>
                  <th className="p-2">Qty</th>
                  <th className="p-2">Price</th>
                  <th className="p-2">GST%</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={`${it.productId}-${idx}`} className="border-t">
                    <td className="p-2">{it.productName}</td>
                    <td className="p-2">{it.hsnCode}</td>
                    <td className="p-2">
                      <Input
                        className="h-8 w-20"
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value) || 1);
                          setItems((prev) =>
                            prev.map((row, i) => {
                              if (i !== idx) return row;
                              const calc = computeLine(qty, row.price, row.gstRate);
                              return { ...row, quantity: qty, ...calc };
                            }),
                          );
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        className="h-8 w-28"
                        type="number"
                        min={0}
                        step="0.01"
                        value={it.price}
                        onChange={(e) => {
                          const price = Number(e.target.value) || 0;
                          setItems((prev) =>
                            prev.map((row, i) => {
                              if (i !== idx) return row;
                              const calc = computeLine(row.quantity, price, row.gstRate);
                              return { ...row, price, ...calc };
                            }),
                          );
                        }}
                      />
                    </td>
                    <td className="p-2">{it.gstRate}%</td>
                    <td className="p-2 text-right">{inr(it.total)}</td>
                    <td className="p-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {!items.length ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      No items yet
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <Label>Discount (₹)</Label>
              <Input
                className="w-40"
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              />
            </div>
            <div className="min-w-[220px] space-y-1 rounded-md border p-3 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{inr(totals.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>-{inr(totals.discount)}</span></div>
              <div className="flex justify-between"><span>CGST</span><span>{inr(totals.cgst)}</span></div>
              <div className="flex justify-between"><span>SGST</span><span>{inr(totals.sgst)}</span></div>
              <div className="flex justify-between"><span>IGST</span><span>{inr(totals.igst)}</span></div>
              <div className="flex justify-between"><span>Round off</span><span>{inr(totals.roundOff)}</span></div>
              <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{inr(totals.total)}</span></div>
            </div>
          </div>
        </CardContent>
      </Card>

      <CreateCustomerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        onCreated={(c) => {
          setSelectedCustomerId(c.id);
          setCustomerFilter('');
        }}
      />

      <CreateProductDialog
        open={productOpen}
        onOpenChange={setProductOpen}
        onCreated={(p) => {
          setSelectedProductId(p.id);
          setUnitPrice(p.price);
        }}
      />
    </div>
  );
}
