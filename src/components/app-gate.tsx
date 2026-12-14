'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';

export function AppGate({ children }: { children: React.ReactNode }) {
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: api.settings.get,
    retry: 1,
    // Don't hang the whole shell forever when the API is down.
    networkMode: 'always',
  });

  if (settings.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading workspace…</div>;
  }

  if (settings.isError) {
    return (
      <div className="mx-auto max-w-lg space-y-3 px-4 py-10 text-sm">
        <p className="font-semibold text-destructive">Cannot reach the billing API</p>
        <p className="text-muted-foreground">
          {(settings.error as Error)?.message || 'Request failed'}. Check that the backend is
          healthy and that <code className="text-xs">NEXT_PUBLIC_API_URL</code> /{' '}
          <code className="text-xs">API_ORIGIN</code> point at it.
        </p>
        <Button size="sm" variant="outline" onClick={() => settings.refetch()}>
          Retry
        </Button>
        <div className="pt-4 opacity-80">{children}</div>
      </div>
    );
  }

  return <>{children}</>;
}
