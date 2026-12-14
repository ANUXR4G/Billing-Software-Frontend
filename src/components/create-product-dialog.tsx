'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PRODUCT_UOMS, type Product } from '@shared/schema';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HsnCodeCombobox } from '@/components/hsn-code-combobox';

export function CreateProductDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: (p: Product) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState(18);
  const [price, setPrice] = useState(0);
  const [stock, setStock] = useState(0);
  const [uom, setUom] = useState('NOS');

  const save = useMutation({
    mutationFn: () =>
      api.products.save({
        name: name.trim(),
        hsnCode: hsnCode.trim(),
        gstRate: Number(gstRate),
        price: Number(price),
        stock: Number(stock),
        uom,
      }),
    onSuccess: async (p) => {
      await qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Product created');
      onCreated?.(p);
      onOpenChange(false);
      setName('');
      setHsnCode('');
      setGstRate(18);
      setPrice(0);
      setStock(0);
      setUom('NOS');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-lg">
          <Dialog.Title className="text-lg font-semibold">Add product</Dialog.Title>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <HsnCodeCombobox
              value={hsnCode}
              onChange={setHsnCode}
              onRateSuggest={(rate) => setGstRate(rate)}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>GST %</Label>
                <Input type="number" min={0} max={100} value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>Price</Label>
                <Input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Stock</Label>
                <Input type="number" min={0} value={stock} onChange={(e) => setStock(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>UOM</Label>
                <select
                  className={nativeSelectClassName}
                  value={uom}
                  onChange={(e) => setUom(e.target.value)}
                >
                  {PRODUCT_UOMS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim() || !hsnCode.trim() || save.isPending}
              onClick={() => save.mutate()}
            >
              Save product
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
