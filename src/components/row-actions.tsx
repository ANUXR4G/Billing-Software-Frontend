'use client';

import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export type RowActionItem = {
  label: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  variant?: 'default' | 'destructive';
  separatorBefore?: boolean;
};

/**
 * One primary CTA + overflow menu so table rows stay a single tidy line.
 */
export function RowActions({
  primary,
  items,
  className,
}: {
  primary?: ReactNode;
  items: RowActionItem[];
  className?: string;
}) {
  const visible = items.filter(Boolean);
  if (!primary && !visible.length) return null;

  return (
    <div className={cn('inline-flex items-center justify-end gap-1', className)}>
      {primary}
      {visible.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 w-9 shrink-0 px-0"
              aria-label="More actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {visible.map((item) => (
              <Fragment key={item.label}>
                {item.separatorBefore ? <DropdownMenuSeparator /> : null}
                {item.href ? (
                  <DropdownMenuItem asChild disabled={item.disabled} variant={item.variant}>
                    <Link href={item.href}>{item.label}</Link>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    disabled={item.disabled}
                    variant={item.variant}
                    onSelect={() => item.onClick?.()}
                  >
                    {item.label}
                  </DropdownMenuItem>
                )}
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
