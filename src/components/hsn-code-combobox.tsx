'use client';

import { useEffect, useMemo, useState } from 'react';
import { suggestGstRate } from '@/utils/hsnRates.js';
import { loadHsnMaster, searchHsnMaster, type HsnMasterEntry } from '@/utils/hsnMaster';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function HsnCodeCombobox({
  value,
  onChange,
  onRateSuggest,
  label = 'HSN / SAC',
}: {
  value: string;
  onChange: (code: string) => void;
  onRateSuggest?: (rate: number, label: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [master, setMaster] = useState<HsnMasterEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadHsnMaster().then((entries) => {
      if (!cancelled) setMaster(entries);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const suggestions = useMemo(() => {
    if (!master) return [];
    return searchHsnMaster(master, value, 12);
  }, [master, value]);

  return (
    <div className="relative space-y-1.5">
      <Label>{label}</Label>
      <Input
        value={value}
        onChange={(e) => {
          const code = e.target.value;
          onChange(code);
          const hint = suggestGstRate(code) as { rate: number; label: string } | null;
          if (hint && onRateSuggest) onRateSuggest(hint.rate, hint.label);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search HSN / SAC code or description…"
        autoComplete="off"
      />
      {open && suggestions.length ? (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover text-sm shadow-md">
          {suggestions.map((s) => (
            <li key={`${s.kind}-${s.code}`}>
              <button
                type="button"
                className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s.code);
                  const hint = suggestGstRate(s.code) as { rate: number; label: string } | null;
                  const rate = s.rate ?? hint?.rate;
                  if (rate != null) onRateSuggest?.(rate, hint?.label || s.label);
                  setOpen(false);
                }}
              >
                <span className="min-w-0">
                  <span className="font-medium">{s.code}</span>
                  <span className="ml-2 text-muted-foreground line-clamp-2">{s.label}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {s.rate != null ? `${s.rate}%` : s.kind.toUpperCase()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open && master && value.trim() && !suggestions.length ? (
        <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover px-3 py-2 text-sm text-muted-foreground shadow-md">
          No matching HSN / SAC in master
        </div>
      ) : null}
    </div>
  );
}
