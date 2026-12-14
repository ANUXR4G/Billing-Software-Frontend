import { HSN_RATES, SAC_RATES, suggestGstRate } from '@/utils/hsnRates.js';

export type HsnMasterEntry = {
  code: string;
  label: string;
  kind: 'hsn' | 'sac';
  rate: number | null;
};

type MasterFile = {
  hsn: Record<string, string>;
  sac: Record<string, string>;
};

let loadPromise: Promise<HsnMasterEntry[]> | null = null;
let cache: HsnMasterEntry[] | null = null;

function withRates(code: string, label: string, kind: 'hsn' | 'sac'): HsnMasterEntry {
  const curated =
    kind === 'sac'
      ? (SAC_RATES as Record<string, { rate: number; label: string }>)[code]
      : (HSN_RATES as Record<string, { rate: number; label: string }>)[code];
  const hinted = suggestGstRate(code) as { rate: number; label: string } | null;
  return {
    code,
    label: curated?.label || label,
    kind,
    rate: curated?.rate ?? hinted?.rate ?? null,
  };
}

function curatedFallback(): HsnMasterEntry[] {
  return [
    ...Object.entries(HSN_RATES as Record<string, { rate: number; label: string }>).map(([code, v]) => ({
      code,
      label: v.label,
      kind: 'hsn' as const,
      rate: v.rate,
    })),
    ...Object.entries(SAC_RATES as Record<string, { rate: number; label: string }>).map(([code, v]) => ({
      code,
      label: v.label,
      kind: 'sac' as const,
      rate: v.rate,
    })),
  ];
}

/** Load full CBIC HSN/SAC master once (from public/data/hsn-sac-master.json). */
export function loadHsnMaster(): Promise<HsnMasterEntry[]> {
  if (cache) return Promise.resolve(cache);
  if (loadPromise) return loadPromise;

  loadPromise = fetch('/data/hsn-sac-master.json')
    .then(async (res) => {
      if (!res.ok) throw new Error(`HSN master HTTP ${res.status}`);
      const data = (await res.json()) as MasterFile;
      const entries: HsnMasterEntry[] = [];
      for (const [code, label] of Object.entries(data.hsn || {})) {
        entries.push(withRates(code, label, 'hsn'));
      }
      for (const [code, label] of Object.entries(data.sac || {})) {
        entries.push(withRates(code, label, 'sac'));
      }
      cache = entries;
      return entries;
    })
    .catch((err) => {
      console.warn('HSN master load failed; using curated rates only', err);
      loadPromise = null;
      cache = curatedFallback();
      return cache;
    });

  return loadPromise;
}

const CURATED_CODES = new Set([
  ...Object.keys(HSN_RATES as Record<string, unknown>),
  ...Object.keys(SAC_RATES as Record<string, unknown>),
]);

/** Ranked search over the master (+ curated rates when master is unavailable). */
export function searchHsnMaster(entries: HsnMasterEntry[], query: string, limit = 12): HsnMasterEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    // Empty focus: show hand-picked HSN/SAC with known GST %, not the whole master.
    const curated = entries.filter((e) => CURATED_CODES.has(e.code));
    return (curated.length ? curated : entries).slice(0, limit);
  }

  const starts: HsnMasterEntry[] = [];
  const includes: HsnMasterEntry[] = [];

  for (const e of entries) {
    const code = e.code.toLowerCase();
    const label = e.label.toLowerCase();
    if (code.startsWith(q) || label.startsWith(q)) starts.push(e);
    else if (code.includes(q) || label.includes(q)) includes.push(e);
    if (starts.length >= limit) break;
  }

  // Prefer shorter (chapter/heading) codes slightly when both start with query.
  starts.sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code));

  const out = [...starts, ...includes];
  return out.slice(0, limit);
}

export function lookupHsnLabel(entries: HsnMasterEntry[], code: string): string | null {
  const clean = String(code || '').replace(/\s+/g, '');
  if (!clean) return null;
  const exact = entries.find((e) => e.code === clean);
  if (exact) return exact.label;
  const six = clean.slice(0, 6);
  const four = clean.slice(0, 4);
  return entries.find((e) => e.code === six)?.label || entries.find((e) => e.code === four)?.label || null;
}
