'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export function LogoUpload({
  value,
  onChange,
  label = 'Logo',
  emptyLabel = 'No logo',
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  label?: string;
  emptyLabel?: string;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={`${label} preview`} className="h-full w-full object-contain" />
          ) : (
            <span className="px-1 text-center text-[10px] text-muted-foreground">{emptyLabel}</span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label className="inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-sm hover:bg-muted">
            Upload
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 800_000) {
                  alert('Keep image under ~800 KB');
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => onChange(String(reader.result || ''));
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {value ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
