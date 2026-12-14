'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function AppGate({ children }: { children: React.ReactNode }) {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });

  if (settings.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading workspace…</div>;
  }

  return <>{children}</>;
}
