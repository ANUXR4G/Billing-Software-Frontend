export type InvoicePaymentStatus = 'pending' | 'completed';
export type InvoicePaymentState = 'unpaid' | 'partial' | 'paid';
export type QuotationStatus = 'open' | 'invoiced';
export type InvoiceTemplate = 'classic' | 'modern' | 'minimal' | 'corporate';
export type FilingFrequency = 'monthly' | 'quarterly';

export type ProductUom =
  | 'NOS' | 'PCS' | 'KGS' | 'GMS' | 'LTR' | 'MLT' | 'MTR' | 'SQM' | 'SQF' | 'CMS' | 'CBM'
  | 'BOX' | 'CTN' | 'BAG' | 'BTL' | 'CAN' | 'DOZ' | 'SET' | 'ROL' | 'PAC' | 'PRS' | 'TON' | 'QTL' | 'UNT' | 'NA';

export const PRODUCT_UOMS: ProductUom[] = [
  'NOS', 'PCS', 'KGS', 'GMS', 'LTR', 'MLT', 'MTR', 'SQM', 'SQF', 'CMS', 'CBM',
  'BOX', 'CTN', 'BAG', 'BTL', 'CAN', 'DOZ', 'SET', 'ROL', 'PAC', 'PRS', 'TON', 'QTL', 'UNT', 'NA',
];

export const INVOICE_TEMPLATES: InvoiceTemplate[] = ['classic', 'modern', 'minimal', 'corporate'];

export const SUBSCRIPTION_PLANS = {
  monthly: { label: 'Monthly', priceInr: 199, months: 1 },
  yearly: { label: 'Yearly', priceInr: 1999, months: 12 },
} as const;

export const GSTR1_SECTIONS = [
  { id: 'b2b', label: 'B2B Invoices - 4A, 4B, 4C, 6B, 6C' },
  { id: 'b2cl', label: 'B2C (Large) Invoices - 5A, 5B' },
  { id: 'exp', label: 'Exports Invoices - 6A' },
  { id: 'cdnr', label: 'Credit or Debit Notes (Registered) - 9B' },
  { id: 'cdnur', label: 'Credit or Debit Notes (Unregistered) - 9B' },
  { id: 'b2b_amd', label: 'Amended B2B Invoices - 9A' },
  { id: 'b2cl_amd', label: 'Amended B2C (Large) Invoices - 9A' },
  { id: 'exp_amd', label: 'Amended Exports Invoices - 9A' },
  { id: 'cdnr_amd', label: 'Amended Credit or Debit Notes (Registered) - 9C' },
  { id: 'cdnur_amd', label: 'Amended Credit or Debit Notes (Unregistered) - 9C' },
  { id: 'b2cs', label: 'B2C (Small) Invoices - 7' },
  { id: 'nil', label: 'Nil Rated Invoices - 8A, 8B, 8C, 8D' },
  { id: 'b2cs_amd', label: 'Amendment B2C (Small) Invoices - 10' },
  { id: 'at', label: 'Tax Liability (Advances Received) - 11A(1), 11A(2)' },
  { id: 'atadj', label: 'Adjustment of Advances - 11B(1), 11B(2)' },
  { id: 'at_amd', label: 'Amended Tax Liability (Advances Received) - 11A' },
  { id: 'atadj_amd', label: 'Amendment of Adjusted Advances - 11B' },
  { id: 'hsn', label: 'HSN Summary - 12 (B2B - B2C Supplies)', summaryOnly: true },
  { id: 'docs', label: 'Document Summary - 13', summaryOnly: true },
] as const;

export const JSON_EXPORT_TYPES = [
  'b2b', 'b2c', 'b2cl', 'exp', 'sez', 'cdn', 'dbn', 'hsn', 'nil', 'exempt', 'nongst', 'gstr1',
] as const;

export interface Customer {
  id: string;
  name: string;
  address: string;
  gstin: string;
  city?: string;
  state?: string;
  pin?: string;
  email?: string;
  phone?: string;
}

export interface Product {
  id: string;
  name: string;
  hsnCode: string;
  gstRate: number;
  price: number;
  stock: number;
  uom: ProductUom | string;
  purchasePrice?: number;
  description?: string;
}

export interface InvoiceItem {
  productId?: string;
  productName: string;
  hsnCode: string;
  quantity: number;
  uom?: string;
  price: number;
  gstRate: number;
  gstAmount: number;
  total: number;
}

export interface GSTBreakupItem {
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
}

export interface SellerDetails {
  shopName?: string;
  legalName?: string;
  address?: string;
  email?: string;
  gstin?: string;
  state?: string;
  logo?: string | null;
  signature?: string | null;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankBranch?: string;
  terms?: string;
}

export interface Invoice {
  id: string;
  billNumber: string;
  customerId: string;
  customerName: string;
  customerAddress: string;
  customerGstin: string;
  items: InvoiceItem[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount: number;
  roundOff: number;
  total: number;
  gstBreakup: GSTBreakupItem[];
  seller?: SellerDetails;
  poNumber?: string;
  poDate?: string;
  /** 'completed' only when nothing is left to pay; partial payments stay 'pending'. */
  paymentStatus: InvoicePaymentStatus;
  /** Derived from the receipts and credit / debit notes recorded against the invoice. */
  paymentState: InvoicePaymentState;
  amountPaid: number;
  /** total + debit notes − credit notes − amount paid (never below 0). */
  balanceDue: number;
  overpaid: number;
  creditNoteTotal: number;
  debitNoteTotal: number;
  createdAt: string;
  invoiceType?: string;
  raw?: Record<string, unknown>;
}

export interface Quotation {
  id: string;
  quoteNumber: string;
  customerId: string;
  customerName: string;
  customerAddress: string;
  customerGstin: string;
  items: InvoiceItem[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount: number;
  roundOff: number;
  total: number;
  gstBreakup: GSTBreakupItem[];
  validUntil: string;
  notes: string;
  status: QuotationStatus;
  invoiceId?: string;
  seller?: SellerDetails;
  createdAt: string;
  raw?: Record<string, unknown>;
}

export interface Settings {
  shopName: string;
  legalName: string;
  address: string;
  email: string;
  gstin: string;
  state: string;
  logo: string | null;
  signature: string | null;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  bankBranch: string;
  terms: string;
  billPrefix: string;
  nextBillNumber: number;
  quotePrefix: string;
  nextQuoteNumber: number;
  invoiceTemplate: InvoiceTemplate;
  invoiceColor: string;
  phone?: string;
  city?: string;
  pin?: string;
  country?: string;
}

export interface BillingDraft {
  selectedCustomerId: string;
  discount: number;
  items: InvoiceItem[];
  selectedProductId: string;
  quantity: number;
  unitPrice: number;
  documentDate: string;
  validUntil: string;
  notes: string;
  billNumber: string;
  billNumberTouched: boolean;
  poNumber: string;
  poDate: string;
}

export const DRAFT_KEYS = {
  invoice: 'gst_billing_invoice_draft',
  quotation: 'gst_billing_quotation_draft',
} as const;

export const PROFILE_PLACEHOLDERS = {
  shopName: 'Your Shop Name',
  address: 'Shop Address',
  gstin: '29ABCDE1234F1Z5',
} as const;
