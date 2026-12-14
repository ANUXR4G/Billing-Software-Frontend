/** Natural sort: prefix → numeric → letter suffix (12, 12A, 13). */
export function naturalDocNumberCompare(a: string, b: string): number {
  const pa = parseDocNumber(a);
  const pb = parseDocNumber(b);
  if (pa.prefix !== pb.prefix) return pa.prefix.localeCompare(pb.prefix);
  if (pa.num !== pb.num) return pa.num - pb.num;
  return pa.suffix.localeCompare(pb.suffix);
}

export function parseDocNumber(value: string): { prefix: string; num: number; suffix: string } {
  const s = String(value || '').trim();
  const m = s.match(/^(.*?)(\d+)([A-Za-z]*)$/);
  if (!m) return { prefix: s.toUpperCase(), num: 0, suffix: '' };
  return {
    prefix: m[1].replace(/[/\-#]+$/g, '').toUpperCase(),
    num: parseInt(m[2], 10) || 0,
    suffix: (m[3] || '').toUpperCase(),
  };
}

export function nextNumberForPrefix(
  existing: string[],
  prefix: string,
  fallbackStart = 1,
  pad = 4,
): string {
  const pref = prefix.toUpperCase();
  let max = fallbackStart - 1;
  for (const n of existing) {
    const p = parseDocNumber(n);
    if (p.prefix === pref || n.toUpperCase().startsWith(pref)) {
      if (p.num > max) max = p.num;
    }
  }
  const next = max + 1;
  return `${prefix}${String(next).padStart(pad, '0')}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
