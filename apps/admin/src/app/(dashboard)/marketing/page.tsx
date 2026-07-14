'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Btn, Field, Input, Select } from '@/components/ui/form';

type DiscountType = 'PERCENT' | 'FIXED' | 'HAPPY_HOUR';

interface Discount {
  id: string;
  name: string;
  type: DiscountType;
  value: number;
  promoCode?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  isActive: boolean;
}

interface LoyaltyProgram {
  id: string;
  name: string;
  pointsPerUnit: number;
  redeemRate: number;
  isActive: boolean;
  _count: { members: number };
}

const DISCOUNT_TYPES: { value: DiscountType; label: string }[] = [
  { value: 'PERCENT', label: 'Процент' },
  { value: 'FIXED', label: 'Фиксированная' },
  { value: 'HAPPY_HOUR', label: 'Счастливый час' },
];

const discountTypeLabel = (type: string) =>
  DISCOUNT_TYPES.find((t) => t.value === type)?.label ?? type;

const toDatetimeLocal = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const emptyDiscountForm = () => ({
  name: '',
  type: 'PERCENT' as DiscountType,
  value: '',
  promoCode: '',
  startAt: '',
  endAt: '',
  isActive: true,
});

const emptyLoyaltyForm = () => ({
  name: '',
  pointsPerUnit: '',
  redeemRate: '',
});

export default function MarketingPage() {
  const qc = useQueryClient();

  const { data: discounts } = useQuery({
    queryKey: ['discounts'],
    queryFn: () => api<Discount[]>('/marketing/discounts'),
  });

  const { data: loyalty } = useQuery({
    queryKey: ['loyalty'],
    queryFn: () => api<LoyaltyProgram[]>('/marketing/loyalty'),
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-8">Маркетинг</h1>

      <DiscountsSection discounts={discounts} qc={qc} />
      <LoyaltySection programs={loyalty} qc={qc} />
    </div>
  );
}

function DiscountsSection({
  discounts,
  qc,
}: {
  discounts?: Discount[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Discount | null>(null);
  const [form, setForm] = useState(emptyDiscountForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyDiscountForm());
    setModalOpen(true);
  };

  const openEdit = (d: Discount) => {
    setEditing(d);
    setForm({
      name: d.name,
      type: d.type,
      value: String(d.value),
      promoCode: d.promoCode ?? '',
      startAt: toDatetimeLocal(d.startAt),
      endAt: toDatetimeLocal(d.endAt),
      isActive: d.isActive,
    });
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        type: form.type,
        value: parseFloat(form.value),
        promoCode: form.promoCode || undefined,
        startAt: form.startAt ? new Date(form.startAt).toISOString() : undefined,
        endAt: form.endAt ? new Date(form.endAt).toISOString() : undefined,
        isActive: form.isActive,
      };
      if (editing) {
        return api(`/marketing/discounts/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/marketing/discounts', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['discounts'] });
      setModalOpen(false);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/marketing/discounts/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['discounts'] }),
  });

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-semibold">Скидки</h2>
        <Btn onClick={openCreate}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Скидка
          </span>
        </Btn>
      </div>

      <div className="grid gap-3 mb-10">
        {discounts?.length === 0 && (
          <p className="text-slate-500">Скидок пока нет</p>
        )}
        {discounts?.map((d) => (
          <div
            key={d.id}
            className="bg-white border rounded-xl p-4 flex justify-between items-center"
          >
            <div>
              <p className="font-medium">{d.name}</p>
              <p className="text-sm text-slate-500">
                {discountTypeLabel(d.type)}: {Number(d.value)}
                {d.type === 'PERCENT' ? '%' : ' ₽'}
                {d.promoCode ? ` · ${d.promoCode}` : ''}
              </p>
              {(d.startAt || d.endAt) && (
                <p className="text-xs text-slate-400 mt-1">
                  {d.startAt ? new Date(d.startAt).toLocaleString('ru') : '—'}
                  {' — '}
                  {d.endAt ? new Date(d.endAt).toLocaleString('ru') : '—'}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className={d.isActive ? 'text-green-600 text-sm' : 'text-red-600 text-sm'}>
                {d.isActive ? 'Активна' : 'Неактивна'}
              </span>
              <button
                onClick={() => openEdit(d)}
                className="p-2 text-slate-500 hover:text-cade-accent hover:bg-slate-100 rounded-lg"
                title="Редактировать"
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={() => remove.mutate(d.id)}
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg"
                title="Удалить"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Редактировать скидку' : 'Новая скидка'}
        wide
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Название скидки"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Тип">
              <Select
                value={form.type}
                onChange={(e) =>
                  setForm({ ...form, type: e.target.value as DiscountType })
                }
              >
                {DISCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Значение">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Промокод">
            <Input
              value={form.promoCode}
              onChange={(e) => setForm({ ...form, promoCode: e.target.value })}
              placeholder="Необязательно"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Начало">
              <Input
                type="datetime-local"
                value={form.startAt}
                onChange={(e) => setForm({ ...form, startAt: e.target.value })}
              />
            </Field>
            <Field label="Окончание">
              <Input
                type="datetime-local"
                value={form.endAt}
                onChange={(e) => setForm({ ...form, endAt: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Активна">
            <label className="flex items-center gap-2 mt-1">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="rounded"
              />
              <span className="text-sm">Скидка активна</span>
            </label>
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!form.name || !form.value || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Сохранение…' : 'Сохранить'}
            </Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}

function LoyaltySection({
  programs,
  qc,
}: {
  programs?: LoyaltyProgram[];
  qc: ReturnType<typeof useQueryClient>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LoyaltyProgram | null>(null);
  const [form, setForm] = useState(emptyLoyaltyForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyLoyaltyForm());
    setModalOpen(true);
  };

  const openEdit = (p: LoyaltyProgram) => {
    setEditing(p);
    setForm({
      name: p.name,
      pointsPerUnit: String(p.pointsPerUnit),
      redeemRate: String(p.redeemRate),
    });
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        pointsPerUnit: parseFloat(form.pointsPerUnit) || 0,
        redeemRate: parseFloat(form.redeemRate) || 0,
      };
      if (editing) {
        return api(`/marketing/loyalty/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/marketing/loyalty', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loyalty'] });
      setModalOpen(false);
    },
  });

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-semibold">Программы лояльности</h2>
        <Btn onClick={openCreate}>
          <span className="flex items-center gap-1">
            <Plus size={16} /> Программа
          </span>
        </Btn>
      </div>

      <div className="grid gap-3">
        {programs?.length === 0 && (
          <p className="text-slate-500">Программ лояльности пока нет</p>
        )}
        {programs?.map((p) => (
          <div
            key={p.id}
            className="bg-white border rounded-xl p-4 flex justify-between items-center"
          >
            <div>
              <p className="font-medium">{p.name}</p>
              <p className="text-sm text-slate-500">
                {p._count.members} участников · {Number(p.pointsPerUnit)} баллов за единицу
                · курс: {Number(p.redeemRate)}
              </p>
            </div>
            <button
              onClick={() => openEdit(p)}
              className="p-2 text-slate-500 hover:text-cade-accent hover:bg-slate-100 rounded-lg"
              title="Редактировать"
            >
              <Pencil size={16} />
            </button>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Редактировать программу' : 'Новая программа лояльности'}
      >
        <div className="space-y-4">
          <Field label="Название">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Название программы"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Баллов за единицу">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.pointsPerUnit}
                onChange={(e) => setForm({ ...form, pointsPerUnit: e.target.value })}
              />
            </Field>
            <Field label="Курс обмена">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.redeemRate}
                onChange={(e) => setForm({ ...form, redeemRate: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Btn variant="secondary" onClick={() => setModalOpen(false)}>
              Отмена
            </Btn>
            <Btn
              disabled={!form.name || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Сохранение…' : 'Сохранить'}
            </Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}
