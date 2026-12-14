import type { GSTBreakupItem, InvoiceItem } from './schema';

/** First 2 digits of a GSTIN are the state code. */
export function stateCodeFromGstin(gstin?: string | null): string {
  const g = String(gstin || '').trim().toUpperCase();
  return /^[0-9]{2}/.test(g) ? g.slice(0, 2) : '';
}

export function isValidGstinFormat(gstin?: string | null): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z][A-Z][0-9A-Z]$/.test(
    String(gstin || '').trim().toUpperCase(),
  );
}

/**
 * Seller state vs buyer GSTIN state → IGST; else CGST+SGST (half each).
 * Blank buyer GSTIN = B2C; treated as intra-state when buyer state unknown.
 */
export function isInterstate(sellerStateCode: string, buyerGstin?: string): boolean {
  const buyer = stateCodeFromGstin(buyerGstin);
  if (!sellerStateCode || !buyer) return false;
  return sellerStateCode !== buyer;
}

export function computeLine(
  quantity: number,
  price: number,
  gstRate: number,
): Pick<InvoiceItem, 'gstAmount' | 'total'> & { taxable: number } {
  const taxable = round2(quantity * price);
  const gstAmount = round2((taxable * gstRate) / 100);
  return { taxable, gstAmount, total: round2(taxable + gstAmount) };
}

export function computeTotals(
  items: InvoiceItem[],
  discount: number,
  sellerStateCode: string,
  buyerGstin?: string,
) {
  const inter = isInterstate(sellerStateCode, buyerGstin);
  const subtotal = round2(items.reduce((s, i) => s + i.quantity * i.price, 0));
  const disc = Math.min(Math.max(0, discount || 0), subtotal);
  const taxableAfterDiscount = round2(subtotal - disc);

  // Pro-rate discount across lines for tax, then group by rate.
  const scale = subtotal > 0 ? taxableAfterDiscount / subtotal : 1;
  const byRate = new Map<number, { taxable: number; tax: number }>();

  for (const item of items) {
    const lineTaxable = round2(item.quantity * item.price * scale);
    const tax = round2((lineTaxable * item.gstRate) / 100);
    const cur = byRate.get(item.gstRate) || { taxable: 0, tax: 0 };
    cur.taxable = round2(cur.taxable + lineTaxable);
    cur.tax = round2(cur.tax + tax);
    byRate.set(item.gstRate, cur);
  }

  const gstBreakup: GSTBreakupItem[] = [];
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  for (const [gstRate, { taxable, tax }] of [...byRate.entries()].sort((a, b) => a[0] - b[0])) {
    if (inter) {
      igst = round2(igst + tax);
      gstBreakup.push({
        gstRate,
        taxableValue: taxable,
        cgst: 0,
        sgst: 0,
        igst: tax,
        totalTax: tax,
      });
    } else {
      const half = round2(tax / 2);
      cgst = round2(cgst + half);
      sgst = round2(sgst + (tax - half));
      gstBreakup.push({
        gstRate,
        taxableValue: taxable,
        cgst: half,
        sgst: round2(tax - half),
        igst: 0,
        totalTax: tax,
      });
    }
  }

  const taxTotal = round2(cgst + sgst + igst);
  const beforeRound = round2(taxableAfterDiscount + taxTotal);
  const roundOff = round2(Math.round(beforeRound) - beforeRound);
  const total = round2(beforeRound + roundOff);

  return {
    subtotal,
    discount: disc,
    cgst,
    sgst,
    igst,
    roundOff,
    total,
    gstBreakup,
    isInterstate: inter,
  };
}

export function classifyGstr1Section(opts: {
  customerGstin: string;
  total: number;
  sellerStateCode: string;
  allTaxZero: boolean;
}): string {
  const { customerGstin, total, sellerStateCode, allTaxZero } = opts;
  if (allTaxZero) return 'nil';
  if (total < 0) return isValidGstinFormat(customerGstin) ? 'cdnr' : 'cdnur';
  if (isValidGstinFormat(customerGstin)) return 'b2b';
  if (isInterstate(sellerStateCode, '') === false && total > 250000) {
    // B2CL needs inter-state + unregistered + > 2.5L; without buyer state use total heuristic only when seller known
  }
  const buyerCode = stateCodeFromGstin(customerGstin);
  if (!isValidGstinFormat(customerGstin) && sellerStateCode && buyerCode && sellerStateCode !== buyerCode && total > 250000) {
    return 'b2cl';
  }
  // Unregistered with no GSTIN: if inter-state can't be proven, treat as B2CS
  if (!isValidGstinFormat(customerGstin) && isInterstate(sellerStateCode, customerGstin) && total > 250000) {
    return 'b2cl';
  }
  return 'b2cs';
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function amountInWords(amount: number): string {
  // Lightweight Indian numbering words for print footer
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const num = Math.floor(Math.abs(amount));
  if (num === 0) return 'Zero Rupees Only';
  const two = (n: number) => (n < 20 ? a[n] : `${b[Math.floor(n / 10)]}${n % 10 ? ` ${a[n % 10]}` : ''}`.trim());
  const three = (n: number) => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return `${h ? `${a[h]} Hundred${r ? ' ' : ''}` : ''}${r ? two(r) : ''}`.trim();
  };
  let n = num;
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const rest = n;
  const parts = [
    crore ? `${three(crore)} Crore` : '',
    lakh ? `${two(lakh)} Lakh` : '',
    thousand ? `${two(thousand)} Thousand` : '',
    rest ? three(rest) : '',
  ].filter(Boolean);
  const paise = Math.round((Math.abs(amount) - num) * 100);
  return `${parts.join(' ')} Rupees${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}
