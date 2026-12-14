import type {
  Customer,
  Invoice,
  InvoiceItem,
  InvoicePaymentStatus,
  InvoicePaymentState,
  Product,
  Quotation,
  QuotationStatus,
  Settings,
  SellerDetails,
} from '@shared/schema';
import { PROFILE_PLACEHOLDERS } from '@shared/schema';
import { computeLine, computeTotals, round2, stateCodeFromGstin } from '@shared/gst';
import { nextNumberForPrefix, todayIso, addDaysIso } from '@shared/bill-number';
import { uid } from '@/lib/utils';
import type { SessionUser } from '@/lib/auth';

function apiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const base = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
  if (base && path.startsWith('/')) return `${base}${path}`;
  return path;
}

async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(apiUrl(url), {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let body: { error?: string; code?: string } | null = null;
    try {
      body = await res.json();
    } catch {
      /* ignore */
    }
    const err = new Error(body?.error || `API error: ${res.status}`) as Error & {
      status: number;
      code?: string;
      body?: unknown;
    };
    err.status = res.status;
    err.code = body?.code;
    err.body = body;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ---------- mappers: schema ↔ existing Free GST backend ----------

function mapCustomer(c: Record<string, unknown>): Customer {
  return {
    id: String(c.id || ''),
    name: String(c.name || ''),
    address: [c.address, c.city, c.pin].filter(Boolean).join(', ') || String(c.address || ''),
    gstin: String(c.gstin || ''),
    city: String(c.city || ''),
    state: String(c.state || ''),
    pin: String(c.pin || ''),
    email: String(c.email || ''),
    phone: String(c.phone || ''),
  };
}

function customerToBackend(c: Partial<Customer> & { id?: string }): Record<string, unknown> {
  return {
    id: c.id || uid('cli'),
    name: c.name || '',
    address: c.address || '',
    gstin: c.gstin || '',
    city: c.city || '',
    state: c.state || '',
    pin: c.pin || '',
    email: c.email || '',
    phone: c.phone || '',
    country: 'India',
  };
}

function mapProduct(p: Record<string, unknown>): Product {
  return {
    id: String(p.id || ''),
    name: String(p.name || ''),
    hsnCode: String(p.hsn || p.hsnCode || ''),
    gstRate: Number(p.taxPercent ?? p.gstRate ?? 0),
    price: Number(p.sellingPrice ?? p.rate ?? p.price ?? 0),
    stock: Number(p.stock ?? 0),
    uom: String(p.unit || p.uom || 'NOS'),
    purchasePrice: Number(p.purchasePrice ?? 0),
    description: String(p.description || ''),
  };
}

function productToBackend(p: Partial<Product> & { id?: string }): Record<string, unknown> {
  const price = Number(p.price ?? 0);
  return {
    id: p.id || uid('prd'),
    name: p.name || '',
    hsn: p.hsnCode || '',
    taxPercent: Number(p.gstRate ?? 0),
    sellingPrice: price,
    rate: price,
    purchasePrice: Number(p.purchasePrice ?? 0),
    unit: p.uom || 'NOS',
    stock: Number(p.stock ?? 0),
    description: p.description || '',
  };
}

function mapItemsFromBill(bill: Record<string, unknown>): InvoiceItem[] {
  const items = (bill.items as Record<string, unknown>[]) || [];
  return items.map((it) => {
    const qty = Number(it.qty ?? it.quantity ?? 1);
    const price = Number(it.rate ?? it.price ?? 0);
    const gstRate = Number(it.taxPercent ?? it.gstRate ?? 0);
    const { gstAmount, total } = computeLine(qty, price, gstRate);
    return {
      productId: String(it.productId || ''),
      productName: String(it.description || it.name || it.productName || ''),
      hsnCode: String(it.hsn || it.hsnCode || ''),
      quantity: qty,
      uom: String(it.unit || it.uom || 'NOS'),
      price,
      gstRate,
      gstAmount: Number(it.gstAmount ?? gstAmount),
      total: Number(it.amount ?? it.total ?? total),
    };
  });
}

function mapInvoice(bill: Record<string, unknown>): Invoice {
  const items = mapItemsFromBill(bill);
  const totals = (bill.totals as Record<string, number>) || {};
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const total = Number(totals.grandTotal ?? bill.total ?? 0);
  const rawState = String(bill.paymentStatus || '').toLowerCase();
  const amountPaid = Number(bill.amountPaid) || 0;
  const creditNoteTotal = Number(bill.creditNoteTotal) || 0;
  const debitNoteTotal = Number(bill.debitNoteTotal) || 0;
  const payable = total + debitNoteTotal - creditNoteTotal;
  // The backend ledger writes balanceDue; older saved bills get it computed.
  const balanceDue =
    bill.balanceDue !== undefined && bill.balanceDue !== null
      ? Number(bill.balanceDue) || 0
      : rawState === 'paid' || rawState === 'completed'
        ? 0
        : Math.max(0, r2(payable - amountPaid));
  const paymentState: InvoicePaymentState =
    rawState === 'paid' || rawState === 'completed' || (amountPaid > 0 && total > 0 && balanceDue <= 0.005)
      ? 'paid'
      : amountPaid > 0.005 || rawState === 'partial'
        ? 'partial'
        : 'unpaid';
  const paymentStatus: InvoicePaymentStatus = paymentState === 'paid' ? 'completed' : 'pending';

  return {
    id: String(bill.id || ''),
    billNumber: String(bill.invoiceNumber || bill.billNumber || ''),
    customerId: String(bill.clientId || bill.customerId || ''),
    customerName: String(bill.clientName || bill.customerName || ''),
    customerAddress: String(bill.clientAddress || bill.customerAddress || ''),
    customerGstin: String(bill.clientGstin || bill.customerGstin || ''),
    items,
    // Gross value before discount. Taxable value is subtotal − discount (GSTR-1, notes, tax pages rely on this).
    subtotal: Number(
      totals.subtotal ??
        (totals.taxable !== undefined ? totals.taxable + Number(totals.discount || 0) : bill.subtotal) ??
        0,
    ),
    cgst: Number(totals.cgst ?? bill.cgst ?? 0),
    sgst: Number(totals.sgst ?? bill.sgst ?? 0),
    igst: Number(totals.igst ?? bill.igst ?? 0),
    discount: Number(totals.discount ?? bill.discount ?? 0),
    roundOff: Number(totals.roundOff ?? bill.roundOff ?? 0),
    total: Number(totals.grandTotal ?? bill.total ?? 0),
    gstBreakup: [],
    poNumber: String(bill.poNumber || ''),
    poDate: String(bill.poDate || ''),
    paymentStatus,
    paymentState,
    amountPaid,
    balanceDue: paymentState === 'paid' ? 0 : balanceDue,
    overpaid: Number(bill.overpaid) || 0,
    creditNoteTotal,
    debitNoteTotal,
    createdAt: String(bill.invoiceDate || bill.date || bill.createdAt || todayIso()),
    invoiceType: String(bill.invoiceType || 'tax-invoice'),
    raw: bill,
  };
}

function mapQuotation(bill: Record<string, unknown>): Quotation {
  const inv = mapInvoice(bill);
  const status: QuotationStatus =
    String(bill.quotationStatus || '').toLowerCase() === 'invoiced' || bill.convertedInvoiceId
      ? 'invoiced'
      : 'open';
  return {
    id: inv.id,
    quoteNumber: inv.billNumber,
    customerId: inv.customerId,
    customerName: inv.customerName,
    customerAddress: inv.customerAddress,
    customerGstin: inv.customerGstin,
    items: inv.items,
    subtotal: inv.subtotal,
    cgst: inv.cgst,
    sgst: inv.sgst,
    igst: inv.igst,
    discount: inv.discount,
    roundOff: inv.roundOff,
    total: inv.total,
    gstBreakup: inv.gstBreakup,
    validUntil: String(bill.validUntil || bill.dueDate || addDaysIso(inv.createdAt, 15)),
    notes: String(
      bill.notes ||
        bill.terms ||
        (bill.data as Record<string, unknown> | undefined)?.customNotes ||
        bill.customNotes ||
        '',
    ),
    status,
    invoiceId: bill.convertedInvoiceId ? String(bill.convertedInvoiceId) : undefined,
    createdAt: inv.createdAt,
    raw: bill,
  };
}

function settingsFromProfile(
  profile: Record<string, unknown>,
  meta: Record<string, unknown> = {},
): Settings {
  const inv = (meta.invoiceNumberSettings as Record<string, unknown>) || {};
  const ui = (meta.uiSettings as Record<string, unknown>) || {};
  return {
    shopName: String(profile.businessName || profile.shopName || ''),
    legalName: String(profile.legalName || profile.businessName || ''),
    address: String(profile.address || ''),
    email: String(profile.email || ''),
    gstin: String(profile.gstin || ''),
    state: String(profile.state || ''),
    logo: (profile.logo as string) || null,
    signature: (profile.signature as string) || null,
    bankName: String(profile.bankName || ''),
    accountNumber: String(profile.accountNumber || ''),
    ifsc: String(profile.ifsc || ''),
    bankBranch: String(profile.bankBranch || ''),
    terms: String(profile.terms || ''),
    billPrefix: String(inv.brandPrefix || 'INV'),
    nextBillNumber: Number(inv.startNumber || 1),
    quotePrefix: String(ui.quotePrefix || 'QT'),
    nextQuoteNumber: Number(ui.nextQuoteNumber || 1),
    invoiceTemplate: (ui.invoiceTemplate as Settings['invoiceTemplate']) || 'classic',
    invoiceColor: String(ui.invoiceColor || '#5D9BD5'),
    phone: String(profile.phone || ''),
    city: String(profile.city || ''),
    pin: String(profile.pin || ''),
    country: String(profile.country || 'India'),
  };
}

export function isProfileComplete(s: Settings | null | undefined): boolean {
  if (!s) return false;
  const blocked = (key: keyof typeof PROFILE_PLACEHOLDERS, val: string) =>
    !val?.trim() || val.trim() === PROFILE_PLACEHOLDERS[key];
  return !(
    blocked('shopName', s.shopName) ||
    blocked('address', s.address) ||
    blocked('gstin', s.gstin) ||
    !s.state?.trim()
  );
}

function invoiceToBill(
  data: {
    id?: string;
    billNumber: string;
    documentDate: string;
    customer: Customer;
    items: InvoiceItem[];
    discount: number;
    poNumber?: string;
    poDate?: string;
    paymentStatus?: InvoicePaymentStatus;
    invoiceType?: string;
    validUntil?: string;
    notes?: string;
    sellerStateCode: string;
    settings?: Settings;
  },
): Record<string, unknown> {
  const totals = computeTotals(data.items, data.discount, data.sellerStateCode, data.customer.gstin);
  const billItems = data.items.map((it) => ({
    productId: it.productId || '',
    description: it.productName,
    hsn: it.hsnCode,
    qty: it.quantity,
    unit: it.uom || 'NOS',
    rate: it.price,
    taxPercent: it.gstRate,
    amount: it.total,
  }));

  return {
    id: data.id || uid('bill'),
    invoiceNumber: data.billNumber,
    invoiceDate: data.documentDate,
    invoiceType: data.invoiceType || 'tax-invoice',
    clientId: data.customer.id,
    clientName: data.customer.name,
    clientAddress: data.customer.address,
    clientGstin: data.customer.gstin,
    clientState: data.customer.state || '',
    items: billItems,
    discount: data.discount,
    poNumber: data.poNumber || '',
    poDate: data.poDate || '',
    paymentStatus: data.paymentStatus === 'completed' ? 'paid' : 'pending',
    amountPaid: data.paymentStatus === 'completed' ? totals.total : 0,
    validUntil: data.validUntil || '',
    notes: data.notes || '',
    terms: data.notes || data.settings?.terms || '',
    totals: {
      taxable: totals.subtotal - totals.discount,
      subtotal: totals.subtotal,
      discount: totals.discount,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      roundOff: totals.roundOff,
      grandTotal: totals.total,
    },
    cgst: totals.cgst,
    sgst: totals.sgst,
    igst: totals.igst,
    total: totals.total,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- public API (schema-shaped) ----------

export const api = {
  customers: {
    list: async () => {
      const rows = await apiFetch<Record<string, unknown>[]>('/api/clients');
      return (rows || []).map(mapCustomer);
    },
    save: async (c: Partial<Customer> & { name: string; address: string }) => {
      const body = customerToBackend(c);
      const res = await apiFetch<{ id?: string }>('/api/clients', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return mapCustomer({ ...body, id: res?.id || body.id });
    },
    remove: (id: string) => apiFetch(`/api/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  products: {
    list: async () => {
      const rows = await apiFetch<Record<string, unknown>[]>('/api/products');
      return (rows || []).map(mapProduct);
    },
    save: async (p: Partial<Product> & { name: string; hsnCode: string; gstRate: number; price: number }) => {
      const body = productToBackend(p);
      const res = await apiFetch<{ id?: string }>('/api/products', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return mapProduct({ ...body, id: res?.id || body.id });
    },
    remove: (id: string) => apiFetch(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  invoices: {
    list: async () => {
      const rows = await apiFetch<Record<string, unknown>[]>('/api/bills');
      return (rows || [])
        .filter((b) => {
          const t = String(b.invoiceType || 'tax-invoice');
          return t !== 'quotation' && t !== 'proforma';
        })
        .map(mapInvoice);
    },
    get: async (id: string) => {
      const rows = await apiFetch<Record<string, unknown>[]>('/api/bills');
      const bill = (rows || []).find((b) => String(b.id) === id);
      if (!bill) throw Object.assign(new Error('Not found'), { status: 404 });
      return mapInvoice(bill);
    },
    save: async (payload: {
      id?: string;
      billNumber: string;
      documentDate: string;
      customer: Customer;
      items: InvoiceItem[];
      discount: number;
      poNumber?: string;
      poDate?: string;
      paymentStatus?: InvoicePaymentStatus;
      settings: Settings;
    }) => {
      const sellerStateCode = stateCodeFromGstin(payload.settings.gstin) || payload.settings.state;
      const bill = invoiceToBill({
        ...payload,
        sellerStateCode,
        invoiceType: 'tax-invoice',
      });
      const res = await apiFetch<{ id?: string }>('/api/bills', {
        method: 'POST',
        body: JSON.stringify(bill),
      });
      return mapInvoice({ ...bill, id: res?.id || bill.id });
    },
    /**
     * Record money received against an invoice. This always goes through a receipt so the
     * Receipts page, Day Book, Reports and the invoice itself stay in agreement.
     */
    recordPayment: async (
      inv: Pick<Invoice, 'id' | 'billNumber' | 'customerName'>,
      p: { amount: number; date?: string; paymentMode?: string; note?: string; auto?: boolean },
    ) =>
      api.receipts.save({
        receiptNo: `RCP-${Date.now().toString().slice(-7)}`,
        date: p.date || todayIso(),
        clientName: inv.customerName,
        amount: p.amount,
        paymentMode: p.paymentMode || 'Bank Transfer',
        note: p.note || '',
        againstInvoice: inv.billNumber,
        invoiceId: inv.id,
        ...(p.auto ? { auto: true } : {}),
      }),
    /** One-click "mark paid" (receipt for the full balance) / "mark unpaid" (remove those quick receipts). */
    setPayment: async (id: string, paymentStatus: InvoicePaymentStatus) => {
      const inv = await api.invoices.get(id);
      if (paymentStatus === 'completed') {
        if (inv.balanceDue > 0.005) {
          await api.invoices.recordPayment(inv, {
            amount: inv.balanceDue,
            paymentMode: 'Other',
            note: 'Marked paid',
            auto: true,
          });
        }
      } else {
        const receipts = await api.receipts.list();
        const mine = receipts.filter(
          (r) =>
            r.auto === true &&
            (String(r.invoiceId || '') === inv.id || (!r.invoiceId && String(r.againstInvoice || '') === inv.billNumber)),
        );
        for (const r of mine) await api.receipts.remove(String(r.id));
      }
      return paymentStatus;
    },
    remove: (id: string) => apiFetch(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    nextNumber: async (prefix: string) => {
      const list = await api.invoices.list();
      return nextNumberForPrefix(
        list.map((i) => i.billNumber),
        prefix || 'INV',
      );
    },
  },

  quotations: {
    list: async () => {
      const rows = await apiFetch<Record<string, unknown>[]>('/api/bills');
      return (rows || [])
        .filter((b) => ['quotation', 'proforma'].includes(String(b.invoiceType || '')))
        .map(mapQuotation);
    },
    get: async (id: string) => {
      const list = await api.quotations.list();
      const q = list.find((x) => x.id === id);
      if (!q) throw Object.assign(new Error('Not found'), { status: 404 });
      return q;
    },
    save: async (payload: {
      id?: string;
      quoteNumber: string;
      documentDate: string;
      customer: Customer;
      items: InvoiceItem[];
      discount: number;
      validUntil: string;
      notes: string;
      settings: Settings;
    }) => {
      const sellerStateCode = stateCodeFromGstin(payload.settings.gstin) || payload.settings.state;
      const bill = invoiceToBill({
        id: payload.id,
        billNumber: payload.quoteNumber,
        documentDate: payload.documentDate,
        customer: payload.customer,
        items: payload.items,
        discount: payload.discount,
        sellerStateCode,
        invoiceType: 'quotation',
        validUntil: payload.validUntil,
        notes: payload.notes,
        settings: payload.settings,
        paymentStatus: 'pending',
      });
      const res = await apiFetch<{ id?: string }>('/api/bills', {
        method: 'POST',
        body: JSON.stringify(bill),
      });
      return mapQuotation({ ...bill, id: res?.id || bill.id });
    },
    remove: (id: string) => apiFetch(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    nextNumber: async (prefix: string) => {
      const list = await api.quotations.list();
      return nextNumberForPrefix(
        list.map((q) => q.quoteNumber),
        prefix || 'QT',
      );
    },
    markInvoiced: async (quotationId: string, invoiceId: string) => {
      const q = await api.quotations.get(quotationId);
      const raw = {
        ...(q.raw || {}),
        id: quotationId,
        quotationStatus: 'invoiced',
        convertedInvoiceId: invoiceId,
      };
      await apiFetch('/api/bills', { method: 'POST', body: JSON.stringify(raw) });
      return mapQuotation(raw);
    },
  },

  settings: {
    get: async () => {
      const [profile, invMeta, uiMeta] = await Promise.all([
        apiFetch<Record<string, unknown>>('/api/profile'),
        apiFetch<{ value?: unknown }>('/api/meta/invoiceNumberSettings').catch(() => ({ value: {} })),
        apiFetch<{ value?: unknown }>('/api/meta/uiSettings').catch(() => ({ value: {} })),
      ]);
      return settingsFromProfile(profile || {}, {
        invoiceNumberSettings: invMeta?.value || {},
        uiSettings: uiMeta?.value || {},
      });
    },
    save: async (s: Settings) => {
      const profile = {
        businessName: s.shopName,
        legalName: s.legalName,
        address: s.address,
        email: s.email,
        gstin: s.gstin,
        state: s.state,
        logo: s.logo,
        signature: s.signature,
        bankName: s.bankName,
        accountNumber: s.accountNumber,
        ifsc: s.ifsc,
        bankBranch: s.bankBranch,
        terms: s.terms,
        phone: s.phone || '',
        city: s.city || '',
        pin: s.pin || '',
        country: s.country || 'India',
      };
      await apiFetch('/api/profile', { method: 'POST', body: JSON.stringify(profile) });
      await apiFetch('/api/meta/invoiceNumberSettings', {
        method: 'POST',
        body: JSON.stringify({
          value: {
            format: 'branded',
            brandPrefix: s.billPrefix,
            startNumber: s.nextBillNumber,
            separator: '/',
            showFinYear: true,
            padDigits: 4,
          },
        }),
      });
      await apiFetch('/api/meta/uiSettings', {
        method: 'POST',
        body: JSON.stringify({
          value: {
            quotePrefix: s.quotePrefix,
            nextQuoteNumber: s.nextQuoteNumber,
            invoiceTemplate: s.invoiceTemplate,
            invoiceColor: s.invoiceColor,
          },
        }),
      });
      return s;
    },
  },

  // Soft auth for schema UI — offline-local by default
  auth: {
    me: async (): Promise<SessionUser | null> => {
      if (typeof window === 'undefined') return null;
      const offlineOwner: SessionUser = {
        id: 'local',
        name: '',
        email: 'local@offline',
        role: 'owner',
        subscriptionActive: true,
      };
      const isPlaceholderName = (n: unknown) => {
        const s = String(n || '').trim().toLowerCase();
        return !s || s === 'local' || s === 'local business' || s === 'user';
      };
      try {
        const raw = localStorage.getItem('gst_session_user');
        if (!raw) return offlineOwner;
        const user = JSON.parse(raw) as SessionUser;
        // Drop the old offline placeholder so the UI can show profile.businessName.
        if (isPlaceholderName(user.name)) user.name = '';
        return user;
      } catch {
        return offlineOwner;
      }
    },
    login: async (email: string, password: string): Promise<SessionUser> => {
      // Prefer admin-created workspace users when they exist on the server.
      try {
        const res = await apiFetch<{ user: Record<string, unknown> }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        const user: SessionUser = {
          id: String(res.user.id || 'usr'),
          name: String(res.user.name || email.split('@')[0] || 'User'),
          email: String(res.user.email || email),
          role: String(res.user.role || 'user'),
          plan: String(res.user.plan || ''),
          planLabel: String(res.user.planLabel || ''),
          createdAt: (res.user.createdAt as string | null) || null,
          expiresAt: (res.user.expiresAt as string | null) ?? null,
          subscriptionActive: Boolean(res.user.subscriptionActive),
          status: String(res.user.status || 'active'),
        };
        localStorage.setItem('gst_session_user', JSON.stringify(user));
        document.cookie = 'gst_session=1; path=/; SameSite=Lax';
        return user;
      } catch (err) {
        const e = err as Error & { status?: number; code?: string };
        // Offline fallback only when admin has not created any managed users yet.
        if (e.status === 404 || e.code === 'NO_MANAGED_USERS') {
          const user: SessionUser = {
            id: 'local',
            name: email.split('@')[0] || 'User',
            email,
            role: 'owner',
            subscriptionActive: true,
          };
          localStorage.setItem('gst_session_user', JSON.stringify(user));
          document.cookie = 'gst_session=1; path=/; SameSite=Lax';
          return user;
        }
        throw err;
      }
    },
    signup: async (name: string, email: string, _password: string): Promise<SessionUser> => {
      const user: SessionUser = { id: uid('usr'), name, email, role: 'owner', subscriptionActive: false };
      localStorage.setItem('gst_session_user', JSON.stringify(user));
      document.cookie = 'gst_session=1; path=/; SameSite=Lax';
      return user;
    },
    logout: async () => {
      localStorage.removeItem('gst_session_user');
      document.cookie = 'gst_session=; path=/; Max-Age=0';
    },
  },

  subscription: {
    get: async () => {
      const user = await api.auth.me();
      const expired =
        user?.expiresAt && new Date(String(user.expiresAt)).getTime() < Date.now();
      const active = Boolean(user?.subscriptionActive) && !expired;
      return {
        status: active ? 'active' : 'inactive',
        plan: String(user?.planLabel || user?.plan || 'yearly'),
        expiresAt: user?.expiresAt || null,
        createdAt: user?.createdAt || null,
        onlinePayments: Boolean(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID),
        history: [] as { id: string; amount: number; at: string; plan: string }[],
      };
    },
  },

  expenses: {
    list: () => apiFetch<Record<string, unknown>[]>('/api/expenses'),
    save: async (expense: Record<string, unknown>) => {
      const body = { ...expense, id: expense.id || uid('exp') };
      const res = await apiFetch<{ id?: string }>('/api/expenses', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { ...body, id: res?.id || body.id };
    },
    remove: (id: string) => apiFetch(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  purchases: {
    list: () => apiFetch<Record<string, unknown>[]>('/api/purchases'),
    save: async (purchase: Record<string, unknown>) => {
      const body = { ...purchase, id: purchase.id || uid('pur') };
      const res = await apiFetch<{ id?: string }>('/api/purchases', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { ...body, id: res?.id || body.id };
    },
    remove: (id: string) => apiFetch(`/api/purchases/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  notes: {
    list: () => apiFetch<Record<string, unknown>[]>('/api/notes'),
    save: async (note: Record<string, unknown>) => {
      const body = { ...note, id: note.id || uid('note') };
      const res = await apiFetch<{ id?: string }>('/api/notes', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { ...body, id: res?.id || body.id };
    },
    remove: (id: string) => apiFetch(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  receipts: {
    list: () => apiFetch<Record<string, unknown>[]>('/api/receipts'),
    save: async (receipt: Record<string, unknown>) => {
      const body = { ...receipt, id: receipt.id || uid('rcp') };
      const res = await apiFetch<{ id?: string }>('/api/receipts', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { ...body, id: res?.id || body.id };
    },
    remove: (id: string) => apiFetch(`/api/receipts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  recurring: {
    list: () => apiFetch<Record<string, unknown>[]>('/api/recurring'),
    save: async (item: Record<string, unknown>) => {
      const body = { ...item, id: item.id || uid('rec') };
      const res = await apiFetch<{ id?: string }>('/api/recurring', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return { ...body, id: res?.id || body.id };
    },
    remove: (id: string) => apiFetch(`/api/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    generate: (id: string) =>
      apiFetch<{ invoiceNumber?: string }>(`/api/recurring/${encodeURIComponent(id)}/generate`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
  },

  control: {
    status: () => apiFetch<Record<string, unknown>>('/api/control-panel/status'),
    backups: () => apiFetch<Array<string | { date?: string; name?: string; size?: number }>>('/api/backups'),
    backupNow: () => apiFetch('/api/backups/now', { method: 'POST', body: JSON.stringify({}) }),
    restoreDatedBackup: (date: string) =>
      apiFetch(`/api/backups/${encodeURIComponent(date)}/restore`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    deleteDatedBackup: (date: string) =>
      apiFetch(`/api/backups/${encodeURIComponent(date)}`, { method: 'DELETE' }),
    health: () => apiFetch<Record<string, unknown>>('/api/health'),
    zipBackup: () => apiFetch<Record<string, unknown>>('/api/control-panel/backup', { method: 'POST' }),
    openDataFolder: () =>
      apiFetch<Record<string, unknown>>('/api/control-panel/open-data-folder', { method: 'POST' }),
    openBackupsFolder: () =>
      apiFetch<Record<string, unknown>>('/api/control-panel/open-backups-folder', { method: 'POST' }),
    launchScript: (action: 'update' | 'restore' | 'move' | 'stop') =>
      apiFetch<Record<string, unknown>>('/api/control-panel/launch-script', {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
  },

  migration: {
    exportAll: () => apiFetch<Record<string, unknown>>('/api/export'),
    importAll: (payload: Record<string, unknown>, overwrite = false) =>
      apiFetch<Record<string, unknown>>(`/api/import${overwrite ? '?overwrite=1' : ''}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};

export type { Customer, Product, Invoice, Quotation, Settings, InvoiceItem, SellerDetails };
export { round2, computeLine, computeTotals };
