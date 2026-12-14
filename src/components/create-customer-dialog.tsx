'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Customer } from '@shared/schema';
import { api } from '@/lib/api';
import { verifyGstin } from '@/components/gstin-verification';
import { GstinCombobox } from '@/components/gstin-combobox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function CreateCustomerDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (c: Customer) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const reset = () => {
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
        name: name.trim(),
        address: address.trim(),
        gstin: check.normalized,
        phone: phone.trim(),
        email: email.trim(),
      });
    },
    onSuccess: async (c) => {
      await qc.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer created');
      onCreated?.(c);
      onOpenChange(false);
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-lg">
          <Dialog.Title className="text-lg font-semibold">Add customer</Dialog.Title>
          <p className="mt-1 text-sm text-muted-foreground">Leave GSTIN blank for unregistered B2C.</p>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <GstinCombobox value={gstin} onChange={setGstin} label="GSTIN (optional)" />
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional" />
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim() || !address.trim() || save.isPending}
              onClick={() => save.mutate()}
            >
              Save customer
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
