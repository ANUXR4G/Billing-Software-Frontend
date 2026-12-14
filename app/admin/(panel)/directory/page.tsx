'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Users } from 'lucide-react';
import { adminApi } from '@/lib/admin-auth';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function AdminDirectoryPage() {
  const [q, setQ] = useState('');
  const directory = useQuery({
    queryKey: ['admin-directory'],
    queryFn: adminApi.directory,
  });

  const needle = q.trim().toLowerCase();
  const businesses = useMemo(() => {
    const rows = directory.data?.businesses || [];
    if (!needle) return rows;
    return rows.filter((b) =>
      [b.name, b.legalName, b.gstin, b.state, b.email, b.phone, b.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [directory.data?.businesses, needle]);

  const customers = useMemo(() => {
    const rows = directory.data?.customers || [];
    if (!needle) return rows;
    return rows.filter((c) =>
      [c.name, c.gstin, c.state, c.email, c.phone, c.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [directory.data?.customers, needle]);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Businesses &amp; customers</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All saved business profiles and customers in this workspace.
          </p>
        </div>
        <Input
          className="max-w-xs"
          placeholder="Search name, GSTIN, phone…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="h-4 w-4" /> Businesses
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {directory.data?.counts.businesses ?? '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" /> Customers
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {directory.data?.counts.customers ?? '—'}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Businesses</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3">Name</th>
                <th className="pb-2 pr-3">GSTIN</th>
                <th className="pb-2 pr-3">State</th>
                <th className="pb-2 pr-3">Contact</th>
                <th className="pb-2">Type</th>
              </tr>
            </thead>
            <tbody>
              {businesses.map((b) => (
                <tr key={b.id} className="border-t align-top">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{b.name}</div>
                    {b.address ? (
                      <div className="mt-0.5 max-w-xs text-xs text-muted-foreground line-clamp-2">
                        {b.address}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs">{b.gstin || '—'}</td>
                  <td className="py-2.5 pr-3">{b.state || '—'}</td>
                  <td className="py-2.5 pr-3 text-xs text-muted-foreground">
                    <div>{b.email || '—'}</div>
                    <div>{b.phone || ''}</div>
                  </td>
                  <td className="py-2.5">
                    <Badge variant={b.kind === 'active' ? 'default' : 'secondary'}>
                      {b.kind === 'active' ? 'Active' : 'Saved'}
                    </Badge>
                  </td>
                </tr>
              ))}
              {!directory.isLoading && businesses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No businesses found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Customers</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3">Name</th>
                <th className="pb-2 pr-3">GSTIN</th>
                <th className="pb-2 pr-3">State</th>
                <th className="pb-2 pr-3">Phone</th>
                <th className="pb-2">Email</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id || c.name} className="border-t align-top">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{c.name}</div>
                    {c.address ? (
                      <div className="mt-0.5 max-w-xs text-xs text-muted-foreground line-clamp-2">
                        {c.address}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-xs">{c.gstin || '—'}</td>
                  <td className="py-2.5 pr-3">{c.state || '—'}</td>
                  <td className="py-2.5 pr-3">{c.phone || '—'}</td>
                  <td className="py-2.5">{c.email || '—'}</td>
                </tr>
              ))}
              {!directory.isLoading && customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No customers found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
