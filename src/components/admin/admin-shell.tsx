'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard,
  KeyRound,
  LogOut,
  Shield,
  ArrowLeft,
  Building2,
  Moon,
  Sun,
  UserPlus,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  adminApi,
  clearAdminSession,
  getAdminToken,
  setAdminSession,
} from '@/lib/admin-auth';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/controls', label: 'System Controls', icon: SlidersHorizontal },
  { href: '/admin/users', label: 'Users & Plans', icon: UserPlus },
  { href: '/admin/directory', label: 'Businesses & Customers', icon: Building2 },
  { href: '/admin/security', label: 'Security', icon: KeyRound },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [ready, setReady] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [username, setUsername] = useState('admin');

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = getAdminToken();
      if (!token) {
        router.replace('/admin/login');
        return;
      }
      try {
        const me = await adminApi.me();
        if (cancelled) return;
        setUsername(me.username);
        setAdminSession(token, me);
        if (me.mustChangePassword && pathname !== '/admin/security') {
          toast.message('Please change the default admin password');
          router.replace('/admin/security');
          return;
        }
        setReady(true);
      } catch {
        clearAdminSession();
        router.replace('/admin/login');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  const logout = async () => {
    try {
      await adminApi.logout();
    } catch {
      /* ignore */
    }
    clearAdminSession();
    toast.message('Admin signed out');
    router.replace('/admin/login');
  };

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Checking admin session…
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">Admin Panel</div>
            <div className="truncate text-[11px] text-muted-foreground">{username}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-2">
          {NAV.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-amber-500/15 font-medium text-amber-700 dark:text-amber-300'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-border p-2">
          {mounted ? (
            <Button
              variant="ghost"
              className="w-full justify-start gap-2"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </Button>
          ) : null}
          <Button asChild variant="ghost" className="w-full justify-start gap-2">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Back to app
            </Link>
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-2" onClick={logout}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-end gap-2 border-b border-border bg-card/80 px-6 backdrop-blur md:px-8">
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
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
