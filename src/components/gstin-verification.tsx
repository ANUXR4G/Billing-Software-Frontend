'use client';

import { useMemo } from 'react';
import { isValidGstinFormat, stateCodeFromGstin } from '@shared/gst';
import { Badge } from '@/components/ui/badge';

/** Lightweight GSTIN checks (format + checksum + state). No live portal call. */
export function verifyGstin(gstin: string): {
  ok: boolean;
  normalized: string;
  stateCode: string;
  checksumOk: boolean;
  message: string;
} {
  const normalized = String(gstin || '').trim().toUpperCase();
  if (!normalized) {
    return { ok: true, normalized: '', stateCode: '', checksumOk: true, message: 'Blank = unregistered B2C' };
  }
  if (!isValidGstinFormat(normalized)) {
    return {
      ok: false,
      normalized,
      stateCode: stateCodeFromGstin(normalized),
      checksumOk: false,
      message: 'Invalid GSTIN format (need 15 characters)',
    };
  }
  const checksumOk = gstinChecksum(normalized);
  if (!checksumOk) {
    return {
      ok: false,
      normalized,
      stateCode: stateCodeFromGstin(normalized),
      checksumOk: false,
      message: 'Checksum failed — GSTIN looks mistyped',
    };
  }
  return {
    ok: true,
    normalized,
    stateCode: stateCodeFromGstin(normalized),
    checksumOk: true,
    message: `Valid · state code ${stateCodeFromGstin(normalized)}`,
  };
}

function gstinChecksum(gstin: string): boolean {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = chars.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === gstin[14];
}

export function GstinVerification({ gstin }: { gstin: string }) {
  const result = useMemo(() => verifyGstin(gstin), [gstin]);
  if (!gstin.trim()) return null;
  return (
    <Badge variant={result.ok ? 'success' : 'destructive'} className="mt-1 font-normal">
      {result.message}
    </Badge>
  );
}
