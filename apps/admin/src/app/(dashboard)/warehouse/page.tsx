'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Btn, Field, Input, Select, Tabs } from '@/components/ui/form';

type DocType = 'RECEIPT' | 'WRITE_OFF' | 'TRANSFER' | 'INVENTORY';

interface Balance {
  id: string;
  quantity: number;
  product: { id: string; name: string; unit: string };
  warehouse: { name: string };
}

interface Document {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  warehouse: { name: string };
  targetWarehouse?: { name: string } | null;
  items: { product: { name: string }; quantity: number }[];
}

interface Product {
  id: string;
  name: string;
  unit: string;
}

const TABS = [
  { id: 'balances', label: 'Остатки' },
  { id: 'documents', label: 'Документы' },
  { id: 'create', label: 'Создать' },
];

const DOC_TYPES: { value: DocType; label: string }[] = [
  { value: 'RECEIPT', label: 'Приход' },
  { value: 'WRITE_OFF', label: 'Списание' },
  { value: 'TRANSFER', label: 'Перемещение' },
  { value: 'INVENTORY', label: 'Инвентаризация' },
];

const DOC_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  DOC_TYPES.map((t) => [t.value, t.label]),
);

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Черновик',
  POSTED: 'Проведён',
};

const emptyItem = () => ({ productId: '', quantity: '' });

export default function WarehousePage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('balances');

  const { data: balances } = useQuery({
    queryKey: ['balances'],
    queryFn: () => api<Balance[]>('/warehouse/balances'),
  });

  const { data: documentsResult } = useQuery({
    queryKey: ['stock-documents'],
    queryFn: () =>
      api<{ data: Document[]; meta: { total: number } }>('/warehouse/documents'),
  });
  const documents = documentsResult?.data;

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api<{ id: string; name: string }[]>('/warehouse'),
  });

  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: () => api<Product[]>('/catalog/products'),
  });

  const postDoc = useMutation({
    mutationFn: (id: string) => api(`/warehouse/documents/${id}/post`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['balances'] });
      qc.invalidateQueries({ queryKey: ['stock-documents'] });
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Склад</h1>
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'balances' && (
        <div className="bg-white border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="text-left p-4">Товар</th>
                <th className="text-left p-4">Склад</th>
                <th className="text-right p-4">Количество</th>
              </tr>
            </thead>
            <tbody>
              {balances?.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-4 text-slate-500">
                    Нет остатков
                  </td>
                </tr>
              )}
              {balances?.map((b) => (
                <tr key={b.id} className="border-b last:border-0">
                  <td className="p-4">{b.product.name}</td>
                  <td className="p-4 text-slate-600">{b.warehouse.name}</td>
                  <td className="p-4 text-right">
                    {Number(b.quantity)} {b.product.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-3">
          {documents?.length === 0 && (
            <p className="text-slate-500">Документов нет</p>
          )}
          {documents?.map((doc) => (
            <div
              key={doc.id}
              className="bg-white border rounded-xl p-4 flex justify-between items-center"
            >
              <div>
                <p className="font-medium">
                  {DOC_TYPE_LABEL[doc.type] ?? doc.type} — {doc.warehouse.name}
                  {doc.targetWarehouse ? ` → ${doc.targetWarehouse.name}` : ''}
                </p>
                <p className="text-sm text-slate-500">
                  {new Date(doc.createdAt).toLocaleString('ru')} · {doc.items.length} поз.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-sm px-2 py-1 rounded ${
                    doc.status === 'POSTED'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}
                >
                  {STATUS_LABEL[doc.status] ?? doc.status}
                </span>
                {doc.status === 'DRAFT' && (
                  <Btn
                    variant="ghost"
                    className="text-cade-accent"
                    disabled={postDoc.isPending}
                    onClick={() => postDoc.mutate(doc.id)}
                  >
                    Провести
                  </Btn>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'create' && (
        <CreateDocumentTab
          warehouses={warehouses}
          products={products}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ['stock-documents'] });
            qc.invalidateQueries({ queryKey: ['balances'] });
            setTab('documents');
          }}
        />
      )}
    </div>
  );
}

function CreateDocumentTab({
  warehouses,
  products,
  onSuccess,
}: {
  warehouses?: { id: string; name: string }[];
  products?: Product[];
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    type: 'RECEIPT' as DocType,
    warehouseId: '',
    targetWarehouseId: '',
    comment: '',
  });
  const [items, setItems] = useState([emptyItem()]);

  const addRow = () => setItems([...items, emptyItem()]);

  const updateRow = (index: number, field: 'productId' | 'quantity', value: string) => {
    setItems(items.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const removeRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const validItems = items.filter(
    (row) => row.productId && parseFloat(row.quantity) > 0,
  );

  const create = useMutation({
    mutationFn: () =>
      api('/warehouse/documents', {
        method: 'POST',
        body: JSON.stringify({
          type: form.type,
          warehouseId: form.warehouseId,
          targetWarehouseId:
            form.type === 'TRANSFER' ? form.targetWarehouseId : undefined,
          comment: form.comment || undefined,
          items: validItems.map((row) => ({
            productId: row.productId,
            quantity: parseFloat(row.quantity),
          })),
        }),
      }),
    onSuccess: () => {
      setForm({ type: 'RECEIPT', warehouseId: '', targetWarehouseId: '', comment: '' });
      setItems([emptyItem()]);
      onSuccess();
    },
  });

  const canSubmit =
    form.warehouseId &&
    validItems.length > 0 &&
    (form.type !== 'TRANSFER' || form.targetWarehouseId);

  return (
    <div className="bg-white border rounded-xl p-5 max-w-2xl space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Тип документа">
          <Select
            value={form.type}
            onChange={(e) =>
              setForm({ ...form, type: e.target.value as DocType, targetWarehouseId: '' })
            }
          >
            {DOC_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Склад">
          <Select
            value={form.warehouseId}
            onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
          >
            <option value="">Выберите склад</option>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {form.type === 'TRANSFER' && (
        <Field label="Склад назначения">
          <Select
            value={form.targetWarehouseId}
            onChange={(e) => setForm({ ...form, targetWarehouseId: e.target.value })}
          >
            <option value="">Выберите склад</option>
            {warehouses
              ?.filter((w) => w.id !== form.warehouseId)
              .map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
          </Select>
        </Field>
      )}

      <Field label="Комментарий">
        <Input
          value={form.comment}
          onChange={(e) => setForm({ ...form, comment: e.target.value })}
          placeholder="Необязательно"
        />
      </Field>

      <div>
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm font-medium text-slate-700">Позиции</span>
          <Btn variant="ghost" onClick={addRow}>
            <span className="flex items-center gap-1">
              <Plus size={16} /> Добавить
            </span>
          </Btn>
        </div>
        <div className="space-y-2">
          {items.map((row, i) => (
            <div key={i} className="flex gap-2 items-end">
              <div className="flex-1">
                {i === 0 && (
                  <span className="text-xs text-slate-500 mb-1 block">Товар</span>
                )}
                <Select
                  value={row.productId}
                  onChange={(e) => updateRow(i, 'productId', e.target.value)}
                >
                  <option value="">Выберите товар</option>
                  {products?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-28">
                {i === 0 && (
                  <span className="text-xs text-slate-500 mb-1 block">Кол-во</span>
                )}
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={row.quantity}
                  onChange={(e) => updateRow(i, 'quantity', e.target.value)}
                />
              </div>
              <button
                onClick={() => removeRow(i)}
                disabled={items.length <= 1}
                className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Btn
          disabled={!canSubmit || create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? 'Создание…' : 'Создать документ'}
        </Btn>
      </div>
    </div>
  );
}
