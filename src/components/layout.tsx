'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from 'next-themes';
import { AppSidebar } from '@/components/app-sidebar';
import { AppGate } from '@/components/app-gate';
import { VoiceAssistant } from '@/components/voice-assistant';
import { api, isProfileComplete } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Menu, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarHover, setSidebarHover] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const quotations = useQuery({ queryKey: ['quotations'], queryFn: api.quotations.list });
  const customers = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const products = useQuery({ queryKey: ['products'], queryFn: api.products.list });
  const me = useQuery({ queryKey: ['auth-me'], queryFn: api.auth.me });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });

  useEffect(() => setMounted(true), []);

  const counts = {
    invoiceCount: invoices.data?.length || 0,
    openQuotationCount: quotations.data?.filter((q) => q.status === 'open').length || 0,
    customerCount: customers.data?.length || 0,
    productCount: products.data?.length || 0,
  };

  const profileIncomplete = settings.data ? !isProfileComplete(settings.data) : false;

  return (
    <div className={cn('flex h-dvh overflow-hidden bg-canvas text-ink')}>
      {/* Desktop: rail width animates with the sidebar so the page shifts when it opens/closes */}
      <div
        className={cn(
          'relative z-40 hidden shrink-0 transition-[width] duration-200 ease-out md:block',
          sidebarHover ? 'w-[272px]' : 'w-[72px]',
        )}
      >
        <div className="absolute inset-y-0 left-0 h-full">
          <AppSidebar
            counts={counts}
            userName={me.data?.name}
            shopName={settings.data?.shopName}
            expanded={sidebarHover}
            onHoverChange={setSidebarHover}
          />
        </div>
      </div>

      {/* Mobile drawer */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-40 h-dvh transform transition-transform md:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <AppSidebar
          counts={counts}
          userName={me.data?.name}
          shopName={settings.data?.shopName}
          forceExpanded
        />
      </div>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-ink/30 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-canvas px-4 md:px-8">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-display text-[16px] tracking-tight text-ink md:hidden">GST Billing</span>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            {profileIncomplete ? (
              <div className="flex min-w-0 max-w-[min(100%,28rem)] items-center gap-2 rounded-md bg-peach/40 px-3 py-1.5 text-ink">
                <div className="min-w-0 hidden sm:block">
                  <div className="truncate text-[13px] font-semibold leading-tight">Complete your business profile</div>
                  <div className="truncate text-[12px] text-body">Shop name, address, GSTIN and state unlock full GST billing.</div>
                </div>
                <div className="truncate text-[13px] font-semibold sm:hidden">Complete profile</div>
                <Button asChild size="sm" className="h-7 shrink-0 px-2.5 text-[13px]">
                  <Link href="/profile">Open profile</Link>
                </Button>
              </div>
            ) : null}

            {mounted ? (
              <Button
                variant="outline"
                size="icon"
                aria-label="Toggle theme"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            ) : null}
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 md:px-8 md:py-8">
          <div className="w-full min-w-0">
            <AppGate>{children}</AppGate>
          </div>
        </main>
      </div>
      <VoiceAssistant />
    </div>
  );
}
