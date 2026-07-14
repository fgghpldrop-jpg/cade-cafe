'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Btn, Field, Input } from '@/components/ui/form';
import { formatMoney } from '@/lib/utils';

interface DeliveryOrder {
  id: string;
  status: string;
  customerName: string;
  customerPhone: string;
  address: string;
  createdAt: string;
  order: { total: number; items: { name: string; quantity: number }[] };
  courier?: { firstName: string; lastName: string };
}

interface Outlet {
  id: string;
  name: string;
}

interface Product {
  id: string;
  name: string;
  isActive?: boolean;
  prices: { price: number }[];
}

interface ApiKeyResult {
  apiKey: string;
  prefix: string;
  scopes: string[];
}

const STATUS_FLOW = ['PENDING', 'PREPARING', 'READY', 'WITH_COURIER', 'DELIVERED'] as const;

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Черновик',
  PENDING: 'Новый',
  ACCEPTED: 'Принят',
  PREPARING: 'Готовится',
  READY: 'Готов',
  PACKED: 'Упакован',
  WITH_COURIER: 'У курьера',
  DELIVERED: 'Доставлен',
  CANCELLED: 'Отменён',
};

export default function DeliveryPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [form, setForm] = useState({
    outletId: '',
    customerName: '',
    customerPhone: '',
    address: '',
    comment: '',
    productId: '',
    quantity: '1',
  });
  const [keyName, setKeyName] = useState('Aggregator');
  const [error, setError] = useState('');

  const { data: deliveries } = useQuery({
    queryKey: ['delivery'],
    queryFn: () => api<DeliveryOrder[]>('/delivery'),
  });
  const { data: outlets } = useQuery({
    queryKey: ['outlets'],
    queryFn: () => api<Outlet[]>('/outlets'),
  });
  const { data: products } = useQuery({
    queryKey: ['products-delivery'],
    queryFn: () => api<Product[]>('/catalog/products'),
  });

  const activeProducts = useMemo(
    () => (products ?? []).filter((p) => p.isActive !== false),
    [products],
  );

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/delivery/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['delivery'] }),
  });

  const create = useMutation({
    mutationFn: () => {
      if (!form.outletId || !form.productId) throw new Error('Выберите точку и товар');
      return api('/delivery', {
        method: 'POST',
        body: JSON.stringify({
          outletId: form.outletId,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          address: form.address,
          comment: form.comment || undefined,
          items: [{ productId: form.productId, quantity: Number(form.quantity) || 1 }],
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['delivery'] });
      setCreateOpen(false);
      setError('');
      setForm({
        outletId: outlets?.[0]?.id ?? '',
        customerName: '',
        customerPhone: '',
        address: '',
        comment: '',
        productId: '',
        quantity: '1',
      });
    },
    onError: (e: Error) => setError(e.message),
  });

  const createKey = useMutation({
    mutationFn: () =>
      api<ApiKeyResult>('/delivery/api-keys', {
        method: 'POST',
        body: JSON.stringify({
          name: keyName || 'API key',
          scopes: ['delivery:write'],
        }),
      }),
    onSuccess: (res) => {
      setCreatedKey(res.apiKey);
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-8 gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Доставка</h1>
          <p className="text-sm text-slate-500 mt-1">Заказы, статусы и ключи для агрегаторов</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="secondary" onClick={() => { setKeysOpen(true); setCreatedKey(null); setError(''); }}>
            API-ключи
          </Btn>
          <Btn
            onClick={() => {
              setCreateOpen(true);
              setError('');
              setForm((f) => ({ ...f, outletId: f.outletId || outlets?.[0]?.id || '' }));
            }}
          >
            + Новая доставка
          </Btn>
        </div>
      </div>

      <div className="space-y-4">
        {deliveries?.length === 0 && (
          <p className="text-slate-500 bg-white border rounded-xl p-6">Нет заказов на доставку</p>
        )}
        {deliveries?.map((d) => (
          <div key={d.id} className="bg-white border rounded-xl p-6">
            <div className="flex justify-between mb-3 gap-3 flex-wrap">
              <div>
                <p className="font-medium">{d.customerName}</p>
                <p className="text-sm text-slate-500">{d.customerPhone}</p>
                <p className="text-sm">{d.address}</p>
                <p className="text-sm text-slate-500 mt-1">
                  {d.order.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')} ·{' '}
                  {formatMoney(d.order.total)}
                </p>
              </div>
              <span className="bg-cade-accent/10 text-cade-accent px-2 py-1 rounded text-sm h-fit">
                {STATUS_LABEL[d.status] ?? d.status}
              </span>
            </div>
            <div className="flex gap-2 flex-wrap">
              {STATUS_FLOW.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateStatus.mutate({ id: d.id, status: s })}
                  className={`text-xs border px-2.5 py-1.5 rounded-lg hover:bg-slate-50 ${
                    d.status === s ? 'border-cade-accent bg-cade-accent/5 text-cade-accent' : ''
                  }`}
                >
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Новая доставка">
        <div className="space-y-3">
          <Field label="Точка">
            <select
              className="w-full border rounded-lg px-3 py-2 text-sm"
              value={form.outletId}
              onChange={(e) => setForm({ ...form, outletId: e.target.value })}
            >
              <option value="">Выберите…</option>
              {outlets?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Имя клиента">
            <Input
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            />
          </Field>
          <Field label="Телефон">
            <Input
              value={form.customerPhone}
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
            />
          </Field>
          <Field label="Адрес">
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </Field>
          <Field label="Комментарий">
            <Input
              value={form.comment}
              onChange={(e) => setForm({ ...form, comment: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Field label="Товар">
                <select
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                >
                  <option value="">Выберите…</option>
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Кол-во">
              <Input
                type="number"
                min={1}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </Field>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setCreateOpen(false)}>
              Отмена
            </Btn>
            <Btn onClick={() => create.mutate()} disabled={create.isPending}>
              Создать
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal open={keysOpen} onClose={() => setKeysOpen(false)} title="API-ключ доставки">
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            Ключ показывается один раз — сохраните его для агрегатора (`x-api-key`).
          </p>
          <Field label="Название">
            <Input value={keyName} onChange={(e) => setKeyName(e.target.value)} />
          </Field>
          {createdKey && (
            <div className="bg-slate-900 text-green-300 rounded-lg p-3 text-xs break-all font-mono">
              {createdKey}
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Btn variant="secondary" onClick={() => setKeysOpen(false)}>
              Закрыть
            </Btn>
            <Btn onClick={() => createKey.mutate()} disabled={createKey.isPending}>
              Создать ключ
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
