import * as React from 'react';
import { cn } from '@/lib/utils';

/** Shared box for text inputs and native selects so form rows line up. */
const control =
  'h-11 min-w-0 max-w-full rounded-md border border-input bg-background text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        control,
        'w-full px-3 file:border-0 file:bg-transparent file:text-sm file:font-medium',
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

/** Full-width native select. Chevron comes from the global select style. */
const nativeSelectClassName = cn(control, 'w-full appearance-none pl-3 pr-9');

/** Toolbar select that sizes to its label instead of stretching. */
const nativeSelectInlineClassName = cn(control, 'w-auto appearance-none pl-3 pr-9');

export { Input, nativeSelectClassName, nativeSelectInlineClassName };
