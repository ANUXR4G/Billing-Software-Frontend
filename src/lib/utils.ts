import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function inr(n: number | undefined | null): string {
  const v = Number(n) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(v);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Bill/quote ids often contain slashes (e.g. QUO/2026-27/0001). Catch-all routes pass them as segments. */
export function resolveRouteDocId(id: string | string[] | undefined): string {
  if (Array.isArray(id)) return id.map((p) => decodeURIComponent(p)).join('/');
  return decodeURIComponent(id || '');
}

/** Split a catch-all path into document id + whether the URL ends with /edit. */
export function resolveRouteDocPath(segments: string | string[] | undefined): {
  id: string;
  isEdit: boolean;
} {
  const parts = Array.isArray(segments)
    ? segments.map((p) => decodeURIComponent(p))
    : String(segments || '')
        .split('/')
        .filter(Boolean)
        .map((p) => decodeURIComponent(p));
  const isEdit = parts.length > 1 && parts[parts.length - 1] === 'edit';
  const id = (isEdit ? parts.slice(0, -1) : parts).join('/');
  return { id, isEdit };
}
