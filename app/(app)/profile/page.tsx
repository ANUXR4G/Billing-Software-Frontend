'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Settings } from '@shared/schema';
import { api, isProfileComplete } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { LogoUpload } from '@/components/logo-upload';
import { GstinCombobox } from '@/components/gstin-combobox';
import { verifyGstin } from '@/components/gstin-verification';

const empty: Settings = {
  shopName: '',
  legalName: '',
  address: '',
  email: '',
  gstin: '',
  state: '',
  logo: null,
  signature: null,
  bankName: '',
  accountNumber: '',
  ifsc: '',
  bankBranch: '',
  terms: '',
  billPrefix: 'INV',
  nextBillNumber: 1,
  quotePrefix: 'QT',
  nextQuoteNumber: 1,
  invoiceTemplate: 'classic',
  invoiceColor: '#5D9BD5',
};

export default function ProfilePage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const [form, setForm] = useState<Settings>(empty);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      const check = verifyGstin(form.gstin);
      if (form.gstin.trim() && !check.ok) throw new Error(check.message);
      return api.settings.save({ ...form, gstin: check.normalized || form.gstin });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Profile saved');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const set = (key: keyof Settings, value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Business Profile"
        description="Required before full billing unlock."
        actions={
          isProfileComplete(form) ? <Badge variant="success">Complete</Badge> : <Badge variant="warning">Incomplete</Badge>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Seller details</CardTitle>
        </CardHeader>
        <CardContent className="grid items-start gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Shop name</Label>
            <Input value={form.shopName} onChange={(e) => set('shopName', e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Legal name</Label>
            <Input value={form.legalName} onChange={(e) => set('legalName', e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Address</Label>
            <Textarea value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <GstinCombobox value={form.gstin} onChange={(v) => set('gstin', v)} />
          <div className="space-y-1.5">
            <Label>State (code or name)</Label>
            <Input value={form.state} onChange={(e) => set('state', e.target.value)} placeholder="e.g. 29 or Karnataka" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
            <LogoUpload value={form.logo} onChange={(logo) => setForm((f) => ({ ...f, logo }))} />
            <LogoUpload
              label="Signature"
              emptyLabel="No signature"
              value={form.signature}
              onChange={(signature) => setForm((f) => ({ ...f, signature }))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bank & terms</CardTitle>
        </CardHeader>
        <CardContent className="grid items-end gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Bank name</Label>
            <Input value={form.bankName} onChange={(e) => set('bankName', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Account number</Label>
            <Input value={form.accountNumber} onChange={(e) => set('accountNumber', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>IFSC</Label>
            <Input value={form.ifsc} onChange={(e) => set('ifsc', e.target.value.toUpperCase())} />
          </div>
          <div className="space-y-1.5">
            <Label>Branch</Label>
            <Input value={form.bankBranch} onChange={(e) => set('bankBranch', e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Terms</Label>
            <Textarea value={form.terms} onChange={(e) => set('terms', e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Invoice preview header</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border p-4" style={{ borderColor: form.invoiceColor }}>
            <div className="text-lg font-semibold" style={{ color: form.invoiceColor }}>
              {form.shopName || 'Your Shop Name'}
            </div>
            <div className="text-sm text-muted-foreground">{form.address || 'Shop Address'}</div>
            <div className="text-sm">GSTIN: {form.gstin || '—'}</div>
          </div>
        </CardContent>
      </Card>

      <Button onClick={() => save.mutate()} disabled={save.isPending}>
        Save profile
      </Button>
    </div>
  );
}
