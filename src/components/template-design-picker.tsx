'use client';

import { Check } from 'lucide-react';
import { INVOICE_TEMPLATES, type InvoiceTemplate } from '@shared/schema';
import { cn } from '@/lib/utils';

const TEMPLATE_META: Record<
  InvoiceTemplate,
  { name: string; description: string; tag: string }
> = {
  classic: {
    name: 'Classic',
    description: 'Accent underline header, clean tax invoice layout.',
    tag: 'General · Trade',
  },
  modern: {
    name: 'Modern',
    description: 'Full-colour header band with white title text.',
    tag: 'Services · Tech',
  },
  minimal: {
    name: 'Minimal',
    description: 'Borderless, light spacing, low visual noise.',
    tag: 'Studios · Design',
  },
  corporate: {
    name: 'Corporate',
    description: 'Double border frame with formal structure.',
    tag: 'Enterprise · B2B',
  },
};

function MiniPreview({ template, color }: { template: InvoiceTemplate; color: string }) {
  return (
    <div
      className={cn(
        'h-[108px] overflow-hidden bg-white text-slate-900',
        template === 'minimal' && 'border-0',
        template === 'modern' && 'rounded-md',
        template === 'corporate' && 'border-2',
        template === 'classic' && 'border border-slate-200',
      )}
      style={template === 'corporate' ? { borderColor: color } : undefined}
    >
      <div
        className={cn('px-2.5 py-2', template === 'modern' && 'text-white')}
        style={
          template === 'modern'
            ? { background: color }
            : { borderBottom: `2px solid ${color}` }
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold leading-none">Your Business</div>
            <div
              className={cn(
                'mt-1 text-[8px] leading-tight',
                template === 'modern' ? 'text-white/80' : 'text-slate-500',
              )}
            >
              GSTIN · Address
            </div>
          </div>
          <div
            className={cn(
              'text-right text-[8px] font-semibold uppercase tracking-wide',
              template === 'modern' ? 'text-white' : 'text-slate-700',
            )}
          >
            Invoice
          </div>
        </div>
      </div>
      <div className="space-y-1.5 px-2.5 py-2">
        <div className="h-1.5 w-2/5 rounded-sm bg-slate-200" />
        <div className="h-1.5 w-3/5 rounded-sm bg-slate-100" />
        <div className="mt-1 overflow-hidden rounded-sm" style={{ background: `${color}18` }}>
          <div className="flex justify-between px-1.5 py-1 text-[7px] font-medium text-slate-600">
            <span>Item</span>
            <span>Amt</span>
          </div>
        </div>
        <div className="flex justify-between text-[7px] text-slate-500">
          <span>Sample line</span>
          <span>₹1,180</span>
        </div>
        <div className="ml-auto h-1.5 w-1/3 rounded-sm" style={{ background: color }} />
      </div>
    </div>
  );
}

export function TemplateDesignPicker({
  value,
  color,
  onChange,
}: {
  value: InvoiceTemplate;
  color: string;
  onChange: (template: InvoiceTemplate) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-medium">Template design</div>
          <p className="text-xs text-muted-foreground">
            Choose how printed invoices and quotations look.
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {INVOICE_TEMPLATES.map((template) => {
          const meta = TEMPLATE_META[template];
          const active = value === template;
          return (
            <button
              key={template}
              type="button"
              onClick={() => onChange(template)}
              className={cn(
                'overflow-hidden rounded-xl border bg-card text-left transition',
                active
                  ? 'border-primary ring-2 ring-primary/25 shadow-sm'
                  : 'border-border hover:border-primary/40 hover:shadow-sm',
              )}
            >
              <MiniPreview template={template} color={color || '#5D9BD5'} />
              <div className="flex items-start gap-2 border-t border-border px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold">{meta.name}</span>
                    {active ? <Check className="h-3.5 w-3.5 text-primary" /> : null}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {meta.description}
                  </p>
                  <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground/80">
                    {meta.tag}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
