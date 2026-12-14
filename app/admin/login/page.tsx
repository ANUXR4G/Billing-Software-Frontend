'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Shield, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi, getAdminToken, setAdminSession } from '@/lib/admin-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminLoginPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!getAdminToken()) return;
    adminApi
      .me()
      .then((me) => {
        router.replace(me.mustChangePassword ? '/admin/security' : '/admin');
      })
      .catch(() => {
        /* stay on login */
      });
  }, [router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await adminApi.login(username.trim(), password);
      setAdminSession(res.token, {
        username: res.username,
        mustChangePassword: res.mustChangePassword,
      });
      toast.success('Admin signed in');
      router.replace(res.mustChangePassword ? '/admin/security' : '/admin');
    } catch (err) {
      toast.error((err as Error).message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-background p-4 text-foreground">
      {mounted ? (
        <Button
          variant="outline"
          size="icon"
          className="absolute right-4 top-4"
          aria-label="Toggle theme"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      ) : null}
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-xl">Admin Panel</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              System admin only. This account is not linked to any business or workspace user.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label>Admin ID</Label>
              <Input
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Password</Label>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button className="w-full bg-amber-500 text-slate-950 hover:bg-amber-400" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in to Admin'}
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Default first-run: <code>admin</code> / <code>Admin@123</code>
          </p>
          <p className="mt-3 text-center text-sm text-muted-foreground">
            <Link href="/" className="text-amber-600 hover:underline dark:text-amber-400">
              Back to GST Billing
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
