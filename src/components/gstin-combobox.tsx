'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GstinVerification } from '@/components/gstin-verification';

export function GstinCombobox({
  value,
  onChange,
  label = 'GSTIN',
  placeholder = '15-char GSTIN or blank for B2C',
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  placeholder?: string;
  testId?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        data-testid={testId}
        value={value}
        maxLength={15}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
      />
      <GstinVerification gstin={value} />
    </div>
  );
}
