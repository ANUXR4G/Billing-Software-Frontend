'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PRODUCT_UOMS } from '@shared/schema';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, nativeSelectClassName } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { HsnCodeCombobox } from '@/components/hsn-code-combobox';
import { SpreadsheetImportDialog } from '@/components/spreadsheet-import-dialog';

export default function ProductsPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['products'], queryFn: api.products.list });
  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    hsnCode: '',
    gstRate: 18,
    price: 0,
    stock: 0,
    uom: 'NOS',
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => !q || p.name.toLowerCase().includes(q) || p.hsnCode.toLowerCase().includes(q));
  }, [data, search]);

  const reset = () => {
    setEditId(null);
    setForm({ name: '', hsnCode: '', gstRate: 18, price: 0, stock: 0, uom: 'NOS' });
  };

  const save = useMutation({
    mutationFn: () => {
      if (!form.name.trim() || !form.hsnCode.trim()) throw new Error('Name and HSN required');
      return api.products.save({ id: editId || undefined, ...form, name: form.name.trim(), hsnCode: form.hsnCode.trim() });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(editId ? 'Product updated' : 'Product added');
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.products.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['products'] });
      toast.success('Product deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products"
        description="Search the full HSN/SAC master (~22k codes). Known rates auto-fill GST %. Import a CSV for bulk add."
        actions={
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            Import CSV
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{editId ? 'Edit product' : 'Add product'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <HsnCodeCombobox
              value={form.hsnCode}
              onChange={(hsnCode) => setForm((f) => ({ ...f, hsnCode }))}
              onRateSuggest={(gstRate) => setForm((f) => ({ ...f, gstRate }))}
            />
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1.5">
                <Label>GST %</Label>
                <Input type="number" min={0} max={100} value={form.gstRate} onChange={(e) => setForm((f) => ({ ...f, gstRate: Number(e.target.value) }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Price</Label>
                <Input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1.5">
                <Label>Stock</Label>
                <Input type="number" min={0} value={form.stock} onChange={(e) => setForm((f) => ({ ...f, stock: Number(e.target.value) }))} />
              </div>
              <div className="space-y-1.5">
                <Label>UOM</Label>
                <select
                  className={nativeSelectClassName}
                  value={form.uom}
                  onChange={(e) => setForm((f) => ({ ...f, uom: e.target.value }))}
                >
                  {PRODUCT_UOMS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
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
            <CardTitle className="text-base">Catalog</CardTitle>
            <Input className="w-full shrink-0 sm:w-56" placeholder="Search name or HSN" value={search} onChange={(e) => setSearch(e.target.value)} />
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading…</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2">Name</th>
                    <th className="pb-2">HSN</th>
                    <th className="pb-2">GST</th>
                    <th className="pb-2">Price</th>
                    <th className="pb-2">Stock</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className="border-t">
                      <td className="py-2 font-medium">{p.name}</td>
                      <td className="py-2">{p.hsnCode}</td>
                      <td className="py-2">{p.gstRate}%</td>
                      <td className="py-2">{inr(p.price)}</td>
                      <td className="py-2">
                        {p.stock} {p.uom}
                      </td>
                      <td className="py-2 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditId(p.id);
                            setForm({
                              name: p.name,
                              hsnCode: p.hsnCode,
                              gstRate: p.gstRate,
                              price: p.price,
                              stock: p.stock,
                              uom: String(p.uom || 'NOS'),
                            });
                          }}
                        >
                          Edit
                        </Button>{' '}
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            if (confirm(`Delete product ${p.name}?`)) del.mutate(p.id);
                          }}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!rows.length ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted-foreground">
                        No products yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      <SpreadsheetImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        kind="products"
        onImport={async (rows) => {
          let ok = 0;
          let failed = 0;
          for (const row of rows) {
            try {
              const name = row.name || row.product || '';
              const hsnCode = row.hsn || row.hsncode || row['hsn code'] || '';
              if (!name || !hsnCode) {
                failed++;
                continue;
              }
              await api.products.save({
                name,
                hsnCode,
                gstRate: Number(row.gst_rate || row.gst || row['gst%'] || 18),
                price: Number(row.price || row.rate || 0),
                stock: Number(row.stock || 0),
                uom: row.uom || row.unit || 'NOS',
              });
              ok++;
            } catch {
              failed++;
            }
          }
          await qc.invalidateQueries({ queryKey: ['products'] });
          return { ok, failed };
        }}
      />
    </div>
  );
}
