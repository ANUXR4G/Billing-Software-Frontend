'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ReceiptText,
  FileText,
  Landmark,
  FileJson,
  FilePlus2,
  ClipboardList,
  Users,
  Package,
  Building2,
  Settings,
  CreditCard,
  ShieldCheck,
  Wallet,
  ShoppingCart,
  RefreshCw,
  Receipt,
  BookOpen,
  ScrollText,
  BarChart3,
  Calculator,
  HardDrive,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';

type NavItem = {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: number;
};

type NavGroup = { group: string; items: NavItem[] };

function initials(name?: string) {
  if (!name?.trim()) return 'GS';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

export function AppSidebar({
  counts,
  userName,
  shopName,
  expanded,
  onHoverChange,
  forceExpanded,
}: {
  counts?: {
    invoiceCount?: number;
    openQuotationCount?: number;
    customerCount?: number;
    productCount?: number;
  };
  isAdmin?: boolean;
  userName?: string;
  shopName?: string;
  expanded?: boolean;
  onHoverChange?: (open: boolean) => void;
  /** Keep fully open (mobile drawer). */
  forceExpanded?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const open = Boolean(forceExpanded || expanded);
  const company = (shopName || '').trim();
  const person = (userName || '').trim();
  // Business profile name first; never surface the old "Local Business" placeholder.
  const primaryName = company || person || 'Workspace';
  const secondaryName =
    company && person && person.toLowerCase() !== company.toLowerCase()
      ? person
      : company
        ? 'Business account'
        : 'Sign in to continue';
  const avatarLabel = company || person;

  const groups: NavGroup[] = [
    {
      group: 'Overview',
      items: [{ path: '/', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      group: 'Billing',
      items: [
        { path: '/invoice', label: 'New Invoice', icon: ReceiptText },
        { path: '/history', label: 'Invoice History', icon: FileText, badge: counts?.invoiceCount },
        { path: '/quotations/new', label: 'Quotation Maker', icon: FilePlus2 },
        {
          path: '/quotations',
          label: 'Quotation History',
          icon: ClipboardList,
          badge: counts?.openQuotationCount,
        },
      ],
    },
    {
      group: 'Catalog',
      items: [
        { path: '/customers', label: 'Customers', icon: Users, badge: counts?.customerCount },
        { path: '/products', label: 'Products', icon: Package, badge: counts?.productCount },
      ],
    },
    {
      group: 'Operations',
      items: [
        { path: '/gst', label: 'GST Export', icon: Landmark },
        { path: '/json-export', label: 'JSON Export', icon: FileJson },
        { path: '/expenses', label: 'Expenses', icon: Wallet },
        { path: '/purchases', label: 'Purchases', icon: ShoppingCart },
        { path: '/recurring', label: 'Recurring', icon: RefreshCw },
        { path: '/receipts', label: 'Receipts', icon: Receipt },
        { path: '/notes', label: 'Credit / Debit Notes', icon: ScrollText },
        { path: '/day-book', label: 'Day Book', icon: BookOpen },
        { path: '/reports', label: 'Reports', icon: BarChart3 },
        { path: '/income-tax', label: 'Income Tax', icon: Calculator },
        { path: '/control-panel', label: 'Control Panel', icon: HardDrive },
      ],
    },
    {
      group: 'Account',
      items: [
        { path: '/profile', label: 'Business Profile', icon: Building2 },
        { path: '/settings', label: 'Settings', icon: Settings },
        { path: '/subscription', label: 'Subscription', icon: CreditCard },
        { path: '/admin/login', label: 'Admin Panel', icon: ShieldCheck },
      ],
    },
  ];

  const navPaths = groups.flatMap((g) => g.items.map((item) => item.path));
  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    const matches = pathname === path || pathname.startsWith(`${path}/`);
    if (!matches) return false;
    // Prefer the longer nav path so /quotations/new does not also select /quotations.
    return !navPaths.some(
      (other) =>
        other !== path &&
        other.length > path.length &&
        (pathname === other || pathname.startsWith(`${other}/`)),
    );
  };

  return (
    <aside
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      className={cn(
        'flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-canvas text-ink transition-[width] duration-200 ease-out dark:bg-surface-soft',
        open ? 'w-[272px]' : 'w-[72px]',
      )}
    >
      {/* Header, avatar and sign-out share one icon column (same left edge as nav icons) in both states */}
      <div className="shrink-0 px-3 pb-3 pt-4">
        <div className="flex h-11 items-center gap-2.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-teal text-sm font-semibold text-white">
            {initials(company || 'GST')}
          </div>
          {open ? (
            <div className="flex h-11 min-w-0 flex-col justify-center leading-tight">
              <div className="font-display truncate text-[17px] tracking-tight text-ink">
                {company || 'GST Billing'}
              </div>
              <div className="truncate text-[13px] font-medium text-muted-foreground">
                {company ? 'GST billing' : 'India GST suite'}
              </div>
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex h-11 items-center gap-2.5" title={primaryName}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lavender text-[12px] font-semibold text-ink dark:bg-teal dark:text-white">
            {initials(avatarLabel)}
          </div>
          {open ? (
            <div className="flex h-11 min-w-0 flex-col justify-center">
              <div className="truncate text-[15px] font-semibold text-ink">{primaryName}</div>
              <div className="truncate text-[13px] text-muted-foreground">{secondaryName}</div>
            </div>
          ) : null}
        </div>
      </div>

      <nav className={cn('min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-2', open ? 'px-3' : 'px-3')}>
        {groups.map((g, gi) => (
          // Same heights in both states so nothing shifts when the sidebar opens/closes
          <div key={g.group} className="mb-2">
            <div className="flex h-7 w-full items-center">
              {open ? (
                <div className="px-2.5 text-[13px] font-semibold uppercase tracking-[1.5px] text-muted-foreground">
                  {g.group}
                </div>
              ) : gi > 0 ? (
                <div className="mx-auto h-px w-6 bg-border" />
              ) : null}
            </div>
            <ul className="flex flex-col gap-1">
              {g.items.map((item) => {
                const active = isActive(item.path);
                const Icon = item.icon;
                return (
                  <li key={item.path} className="w-full">
                    <Link
                      href={item.path}
                      title={item.label}
                      aria-label={item.label}
                      className={cn(
                        'flex h-11 items-center rounded-md text-[15px] font-medium transition-colors',
                        open ? 'gap-2.5 px-3' : 'mx-auto w-11 justify-center p-0',
                        active
                          ? 'bg-teal text-white hover:bg-teal hover:text-white'
                          : 'text-muted-foreground hover:bg-surface-card hover:text-ink dark:text-body dark:hover:bg-surface-card dark:hover:text-ink',
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                      {open ? (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {typeof item.badge === 'number' && item.badge > 0 ? (
                            <Badge
                              variant="secondary"
                              className={cn(
                                'h-5 min-w-5 justify-center border-0 px-1.5 text-[10px]',
                                active ? 'bg-white/20 text-white' : 'bg-surface-strong text-ink',
                              )}
                            >
                              {item.badge}
                            </Badge>
                          ) : null}
                        </>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border bg-surface-soft px-3 py-3 dark:bg-canvas/40">
        <Button
          variant="ghost"
          title="Sign out"
          aria-label="Sign out"
          className={cn(
            'h-11 justify-start gap-2.5 rounded-md px-3 text-muted-foreground hover:bg-surface-card hover:text-ink [&_svg]:size-5',
            open ? 'w-full' : 'mx-auto w-11 shrink-0 justify-center px-0',
          )}
          onClick={async () => {
            await api.auth.logout();
            toast.message('Signed out');
            router.push('/login');
          }}
        >
          <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.75} />
          {open ? <span>Sign out</span> : null}
        </Button>
      </div>
    </aside>
  );
}
