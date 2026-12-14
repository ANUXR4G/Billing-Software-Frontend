import type { Customer, Product } from '@shared/schema';

export type VoiceLine = {
  product: Product;
  quantity: number;
  score: number;
  raw: string;
};

export type VoiceInvoiceDraft = {
  transcript: string;
  customer: Customer | null;
  customerScore: number;
  customerRaw: string;
  lines: VoiceLine[];
  wantsCreate: boolean;
  wantsQuotation: boolean;
  unmatchedProducts: string[];
  errors: string[];
};

const WORD_QTY: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  dozen: 12,
  half: 0.5,
};

function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[^\w\s.&/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(s: string) {
  return normalize(s).split(' ').filter(Boolean);
}

function scoreName(query: string, candidate: string) {
  const q = normalize(query);
  const c = normalize(candidate);
  if (!q || !c) return 0;
  if (c === q) return 1;
  if (c.includes(q) || q.includes(c)) return 0.92;
  const qt = tokens(q);
  const ct = new Set(tokens(c));
  if (!qt.length) return 0;
  let hit = 0;
  for (const t of qt) {
    if (ct.has(t)) hit += 1;
    else if ([...ct].some((x) => x.startsWith(t) || t.startsWith(x))) hit += 0.6;
  }
  return hit / qt.length;
}

function bestMatch<T extends { name: string }>(query: string, items: T[], min = 0.45) {
  let best: { item: T; score: number } | null = null;
  for (const item of items) {
    const score = scoreName(query, item.name);
    if (score < min) continue;
    if (!best || score > best.score) best = { item, score };
  }
  return best;
}

function extractCustomerPhrase(text: string) {
  const n = normalize(text);
  const patterns = [
    /(?:create|make|new|generate|prepare)?\s*(?:an?\s+)?(?:invoice|bill|quotation|quote)\s+(?:for|to|of)\s+(.+?)(?:\s+(?:add|include|with|put|and then|then)\b|$)/i,
    /(?:for|to)\s+(?:customer|client)?\s*(.+?)(?:\s+(?:create|make|add|include|with)\b|$)/i,
    /customer\s+(?:is|named)?\s*(.+?)(?:\s+(?:add|include|create|with)\b|$)/i,
  ];
  for (const re of patterns) {
    const m = n.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return '';
}

function extractProductChunks(text: string) {
  const n = normalize(text);
  // Prefer segment after add/include/with products
  let body = n;
  const addAt = n.search(/\b(?:add|include|with|put)\b/);
  if (addAt >= 0) body = n.slice(addAt);

  body = body
    .replace(/^(?:add|include|with|put)\s+/i, '')
    .replace(/\b(?:and\s+)?(?:then\s+)?(?:create|make|generate|save|prepare)\s+(?:the\s+)?(?:invoice|bill|quotation|quote)\b.*$/i, '')
    .replace(/\bcreate\s+(?:an?\s+)?(?:invoice|bill).*$/i, '')
    .trim();

  if (!body) return [] as string[];

  return body
    .split(/\s*(?:,| and | plus | also )\s*/i)
    .map((x) => x.replace(/^(?:add|include|with|put)\s+/i, '').trim())
    .filter((x) => x && !/^(invoice|bill|quotation|quote|please|thanks)$/i.test(x));
}

function parseQtyAndName(chunk: string): { qty: number; name: string } {
  const n = normalize(chunk)
    .replace(/^(?:of|the|item|product)\s+/, '')
    .trim();
  const m = n.match(/^(\d+(?:\.\d+)?)\s*(?:x|pcs|nos|units?|qty)?\s*(.+)$/i);
  if (m) return { qty: Number(m[1]) || 1, name: m[2].trim() };
  const wm = n.match(/^([a-z]+)\s+(.+)$/i);
  if (wm && WORD_QTY[wm[1].toLowerCase()] != null) {
    return { qty: WORD_QTY[wm[1].toLowerCase()], name: wm[2].trim() };
  }
  return { qty: 1, name: n };
}

export function parseVoiceInvoiceCommand(
  transcript: string,
  customers: Customer[],
  products: Product[],
): VoiceInvoiceDraft {
  const text = transcript.trim();
  const lower = normalize(text);
  const wantsQuotation = /\b(quotation|quote)\b/.test(lower);
  const wantsCreate =
    /\b(create|make|generate|save|prepare|finali[sz]e)\b/.test(lower) &&
    /\b(invoice|bill|quotation|quote)\b/.test(lower);

  const customerRaw = extractCustomerPhrase(text);
  const customerHit = customerRaw ? bestMatch(customerRaw, customers, 0.4) : null;

  const chunks = extractProductChunks(text);
  const lines: VoiceLine[] = [];
  const unmatchedProducts: string[] = [];

  for (const chunk of chunks) {
    const { qty, name } = parseQtyAndName(chunk);
    if (!name || name.length < 2) continue;
    // skip leftover customer fragments
    if (customerRaw && scoreName(name, customerRaw) > 0.8) continue;
    const hit = bestMatch(name, products, 0.4);
    if (!hit) {
      unmatchedProducts.push(name);
      continue;
    }
    lines.push({ product: hit.item, quantity: qty > 0 ? qty : 1, score: hit.score, raw: chunk });
  }

  const errors: string[] = [];
  if (!customerHit) errors.push(customerRaw ? `No customer matched “${customerRaw}”` : 'Say a customer, e.g. “invoice for Acme Traders”');
  if (!lines.length) errors.push('Say products to add, e.g. “add 2 notebooks and 1 consulting service”');

  return {
    transcript: text,
    customer: customerHit?.item || null,
    customerScore: customerHit?.score || 0,
    customerRaw,
    lines,
    wantsCreate,
    wantsQuotation,
    unmatchedProducts,
    errors,
  };
}

export const VOICE_EXAMPLES = [
  'Create invoice for Acme Traders, add 2 notebooks and 1 consulting service, create the invoice',
  'For customer Sharma Stores add three steel pipes and save invoice',
  'Make a quotation for Blue Tech, add laptop bag and mouse',
];
