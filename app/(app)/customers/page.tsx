'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { verifyGstin } from '@/components/gstin-verification';
import { GstinCombobox } from '@/components/gstin-combobox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { RowActions } from '@/components/row-actions';

export default function CustomersPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['customers'], queryFn: api.customers.list });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: api.invoices.list });
  const [search, setSearch] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q),
    );
  }, [data, search]);

  // Invoices belong to a customer by id (or by name for older / imported ones).
  const ledger = useMemo(() => {
    const map = new Map<string, { count: number; due: number }>();
    for (const c of data) {
      const mine = (invoices.data || []).filter((i) => (i.customerId ? i.customerId === c.id : i.customerName === c.name));
      map.set(c.id, { count: mine.length, due: mine.reduce((s, i) => s + i.balanceDue, 0) });
    }
    return map;
  }, [data, invoices.data]);

  const reset = () => {
    setEditId(null);
    setName('');
    setGstin('');
    setAddress('');
    setPhone('');
    setEmail('');
  };

  const save = useMutation({
    mutationFn: () => {
      if (!name.trim() || !address.trim()) throw new Error('Name and address required');
      const check = verifyGstin(gstin);
      if (gstin.trim() && !check.ok) throw new Error(check.message);
      return api.customers.save({
        id: editId || undefined,
        name: name.trim(),
        address: address.trim(),
        gstin: check.normalized,
        phone: phone.trim(),
        email: email.trim(),
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['customers'] });
      toast.success(editId ? 'Customer updated' : 'Customer added');
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.customers.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        description="Blank GSTIN = unregistered B2C. GSTIN is checksum-validated."
        actions={
          <Button asChild>
            <Link href="/invoice">New invoice</Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">{editId ? 'Edit customer' : 'Add customer'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input data-testid="input-customer-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <GstinCombobox value={gstin} onChange={setGstin} label="GSTIN (optional)" />
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input
                data-testid="input-customer-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                {editId ? 'Update' : 'Add'}
              </Button>
              {editId ? (
                <Button variant="outline" onClick={reset}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Directory ({data.length})</CardTitle>
            <Input
              className="w-full shrink-0 sm:w-56"
              placeholder="Search name, GSTIN, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading…</div>
            ) : !data.length ? (
              <EmptyState
                title="No customers yet"
                description="Add your first customer to speed up invoicing."
              />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Name</th>
                    <th className="pb-2">GSTIN</th>
                    <th className="pb-2">Contact</th>
                    <th className="pb-2">Address</th>
                    <th className="pb-2 text-right">Outstanding</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className="border-t align-top">
                      <td className="py-2 font-medium">{c.name}</td>
                      <td className="py-2">{c.gstin || '—'}</td>
                      <td className="py-2 text-xs text-muted-foreground">
                        <div>{c.phone || '—'}</div>
                        <div>{c.email || ''}</div>
                      </td>
                      <td className="py-2 max-w-[14rem] truncate">{c.address}</td>
                      <td className="py-2 text-right">
                        {(ledger.get(c.id)?.count || 0) > 0 ? (
                          <Link
                            className="hover:underline"
                            href={`/history?q=${encodeURIComponent(c.name)}${ledger.get(c.id)!.due > 0 ? '&status=due' : ''}`}
                          >
                            <div className={ledger.get(c.id)!.due > 0 ? 'font-semibold' : 'text-muted-foreground'}>
                              {inr(ledger.get(c.id)!.due)}
                            </div>
                            <div className="text-xs text-muted-foreground">{ledger.get(c.id)!.count} invoices</div>
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2 text-right">
                        <RowActions
                          primary={
                            <Button asChild size="sm">
                              <Link href={`/invoice?customerId=${encodeURIComponent(c.id)}`}>Invoice</Link>
                            </Button>
                          }
                          items={[
                            {
                              label: 'New quotation',
                              href: `/quotations/new?customerId=${encodeURIComponent(c.id)}`,
                            },
                            {
                              label: 'Edit',
                              onClick: () => {
                                setEditId(c.id);
                                setName(c.name);
                                setGstin(c.gstin);
                                setAddress(c.address);
                                setPhone(c.phone || '');
                                setEmail(c.email || '');
                              },
                            },
                            {
                              label: 'Delete',
                              variant: 'destructive',
                              separatorBefore: true,
                              onClick: () => {
                                const n = ledger.get(c.id)?.count || 0;
                                const extra = n
                                  ? `\n\n${n} invoice(s) were issued to this customer. They keep the name and details they were created with, and stay in Invoice History.`
                                  : '';
                                if (confirm(`Delete customer ${c.name}?${extra}`)) del.mutate(c.id);
                              },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted-foreground">
                        No customers match.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
