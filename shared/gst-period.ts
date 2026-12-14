import type { FilingFrequency } from './schema';

/** IST calendar helpers for GSTR periods. */
export function todayIst(): Date {
  const s = new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  return new Date(s);
}

export function formatPeriodLabel(period: string, frequency: FilingFrequency): string {
  // period: YYYY-MM or YYYY-Qn
  if (frequency === 'quarterly') {
    const m = period.match(/^(\d{4})-Q([1-4])$/);
    if (!m) return period;
    const q = Number(m[2]);
    const months = ['Apr–Jun', 'Jul–Sep', 'Oct–Dec', 'Jan–Mar'][q - 1];
    return `Q${q} ${m[1]} (${months})`;
  }
  const m = period.match(/^(\d{4})-(\d{2})$/);
  if (!m) return period;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function recentReturnPeriods(frequency: FilingFrequency, count = 12): string[] {
  const now = todayIst();
  const out: string[] = [];
  if (frequency === 'monthly') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let i = 0; i < count; i++) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      out.push(`${y}-${m}`);
      d.setMonth(d.getMonth() - 1);
    }
    return out;
  }
  // Indian FY quarters: Q1 Apr-Jun … Q4 Jan-Mar
  let year = now.getFullYear();
  let month = now.getMonth(); // 0-based
  let q = month <= 2 ? 4 : month <= 5 ? 1 : month <= 8 ? 2 : 3;
  let fyStart = month <= 2 ? year - 1 : year;
  for (let i = 0; i < count; i++) {
    const labelYear = q === 4 ? fyStart + 1 : fyStart;
    out.push(`${labelYear}-Q${q}`);
    q -= 1;
    if (q < 1) {
      q = 4;
      fyStart -= 1;
    }
  }
  return out;
}

export function periodDateRange(period: string, frequency: FilingFrequency): { from: string; to: string } {
  if (frequency === 'quarterly') {
    const m = period.match(/^(\d{4})-Q([1-4])$/);
    if (!m) return { from: '', to: '' };
    const y = Number(m[1]);
    const q = Number(m[2]);
    // Q1 Apr–Jun, Q2 Jul–Sep, Q3 Oct–Dec, Q4 Jan–Mar (label year = FY end for Q4)
    const map: Record<number, { fy: number; startMonth: number; endMonth: number }> = {
      1: { fy: y, startMonth: 3, endMonth: 5 },
      2: { fy: y, startMonth: 6, endMonth: 8 },
      3: { fy: y, startMonth: 9, endMonth: 11 },
      4: { fy: y, startMonth: 0, endMonth: 2 },
    };
    const meta = map[q];
    const start = new Date(meta.fy, meta.startMonth, 1);
    const end = new Date(meta.fy, meta.endMonth + 1, 0);
    return { from: iso(start), to: iso(end) };
  }
  const m = period.match(/^(\d{4})-(\d{2})$/);
  if (!m) return { from: '', to: '' };
  const start = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  const end = new Date(Number(m[1]), Number(m[2]), 0);
  return { from: iso(start), to: iso(end) };
}

function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
