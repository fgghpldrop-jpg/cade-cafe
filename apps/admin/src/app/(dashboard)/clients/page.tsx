'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

interface DiscountGroup {
  id: string;
  name: string;
  discountPercent: number;
  bonusPercent: number;
  minTotalSpent: number;
  _count?: { customers: number };
}

interface Customer {
  id: string;
  name: string;
  phone: string;
  cardNumber?: string | null;
  bonusBalance: number;
  totalSpent: number;
  visitCount: number;
  discountGroupId?: string | null;
  discountGroup?: { id?: string; name: string } | null;
}

export default function ClientsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', cardNumber: '', discountGroupId: '' });
  const [groupForm, setGroupForm] = useState({
    name: '',
    discountPercent: '',
    bonusPercent: '',
    minTotalSpent: '',
  });
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [bonusDraft, setBonusDraft] = useState<Record<string, string>>({});

  const { data: customers } = useQuery({
    queryKey: ['customers', search],
    queryFn: () =>
      api<Customer[]>(`/crm/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  });
  const { data: groups } = useQuery({
    queryKey: ['discount-groups'],
    queryFn: () => api<DiscountGroup[]>('/crm/discount-groups'),
  });

  const saveCustomer = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        phone: form.phone,
        cardNumber: form.cardNumber || undefined,
        discountGroupId: form.discountGroupId || undefined,
      };
      if (editingId) {
        return api(`/crm/customers/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      }
      return api('/crm/customers', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      setForm({ name: '', phone: '', cardNumber: '', discountGroupId: '' });
      setEditingId(null);
      setShowForm(false);
    },
  });

  const adjustBonus = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      api(`/crm/customers/${id}/bonus`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      setBonusDraft((prev) => ({ ...prev, [vars.id]: '' }));
    },
  });

  const createGroup = useMutation({
    mutationFn: () =>
      api('/crm/discount-groups', {
        method: 'POST',
        body: JSON.stringify({
          name: groupForm.name,
          discountPercent: Number(groupForm.discountPercent) || 0,
          bonusPercent: Number(groupForm.bonusPercent) || 0,
          minTotalSpent: Number(groupForm.minTotalSpent) || 0,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['discount-groups'] });
      setGroupForm({ name: '', discountPercent: '', bonusPercent: '', minTotalSpent: '' });
      setShowGroupForm(false);
    },
  });

  function startEdit(c: Customer) {
    setEditingId(c.id);
    setForm({
      name: c.name,
      phone: c.phone,
      cardNumber: c.cardNumber ?? '',
      discountGroupId: c.discountGroupId || c.discountGroup?.id || '',
    });
    setShowForm(true);
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold">Клиенты</h1>
          <p className="text-sm text-slate-500 mt-1">CRM, группы скидок и бонусы</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm({ name: '', phone: '', cardNumber: '', discountGroupId: '' });
            setShowForm((v) => !v);
          }}
          className="cade-btn-primary"
        >
          {showForm && !editingId ? 'Отмена' : '+ Новый клиент'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white border rounded-xl p-4 mb-6 grid md:grid-cols-5 gap-3">
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Имя"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Телефон"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Карта (необязательно)"
            value={form.cardNumber}
            onChange={(e) => setForm({ ...form, cardNumber: e.target.value })}
          />
          <select
            className="border rounded-lg px-3 py-2 text-sm"
            value={form.discountGroupId}
            onChange={(e) => setForm({ ...form, discountGroupId: e.target.value })}
          >
            <option value="">Без группы</option>
            {groups?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!form.name || !form.phone || saveCustomer.isPending}
            onClick={() => saveCustomer.mutate()}
            className="cade-btn-primary"
          >
            {editingId ? 'Обновить' : 'Сохранить'}
          </button>
        </div>
      )}

      <input
        className="border rounded-lg px-3 py-2 text-sm mb-4 w-full max-w-sm"
        placeholder="Поиск по имени, телефону, карте"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="bg-white border rounded-xl overflow-hidden mb-10">
        <table className="w-full">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left p-4">Клиент</th>
              <th className="text-left p-4">Телефон</th>
              <th className="text-left p-4">Группа</th>
              <th className="text-right p-4">Бонусы</th>
              <th className="text-right p-4">Сумма покупок</th>
              <th className="text-right p-4">Визитов</th>
              <th className="p-4 w-48" />
            </tr>
          </thead>
          <tbody>
            {customers?.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-slate-500">
                  Клиентов пока нет
                </td>
              </tr>
            )}
            {customers?.map((c) => (
              <tr key={c.id} className="border-b">
                <td className="p-4 font-medium">
                  {c.name}
                  {c.cardNumber ? ` · №${c.cardNumber}` : ''}
                </td>
                <td className="p-4 text-slate-600">{c.phone}</td>
                <td className="p-4 text-slate-600">{c.discountGroup?.name ?? '—'}</td>
                <td className="p-4 text-right">{c.bonusBalance}</td>
                <td className="p-4 text-right">{formatMoney(c.totalSpent)}</td>
                <td className="p-4 text-right">{c.visitCount}</td>
                <td className="p-4">
                  <div className="flex flex-col items-end gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(c)}
                      className="text-xs text-cade-accent hover:underline"
                    >
                      Изменить
                    </button>
                    <div className="flex gap-1">
                      <input
                        className="border rounded px-2 py-1 text-xs w-20"
                        placeholder="±бонус"
                        value={bonusDraft[c.id] ?? ''}
                        onChange={(e) =>
                          setBonusDraft((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="text-xs border rounded px-2 py-1 hover:bg-slate-50"
                        disabled={adjustBonus.isPending || !bonusDraft[c.id]}
                        onClick={() =>
                          adjustBonus.mutate({
                            id: c.id,
                            amount: Number(bonusDraft[c.id]) || 0,
                          })
                        }
                      >
                        OK
                      </button>
                    </div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center mb-4">
        <h2 className="font-semibold">Скидочные группы</h2>
        <button
          type="button"
          onClick={() => setShowGroupForm((v) => !v)}
          className="text-cade-accent text-sm hover:underline"
        >
          {showGroupForm ? 'Отмена' : '+ Группа'}
        </button>
      </div>

      {showGroupForm && (
        <div className="bg-white border rounded-xl p-4 mb-6 grid md:grid-cols-5 gap-3">
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Название"
            value={groupForm.name}
            onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
          />
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Скидка %"
            type="number"
            value={groupForm.discountPercent}
            onChange={(e) => setGroupForm({ ...groupForm, discountPercent: e.target.value })}
          />
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Бонусы %"
            type="number"
            value={groupForm.bonusPercent}
            onChange={(e) => setGroupForm({ ...groupForm, bonusPercent: e.target.value })}
          />
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Порог, сумма покупок"
            type="number"
            value={groupForm.minTotalSpent}
            onChange={(e) => setGroupForm({ ...groupForm, minTotalSpent: e.target.value })}
          />
          <button
            type="button"
            disabled={!groupForm.name || createGroup.isPending}
            onClick={() => createGroup.mutate()}
            className="cade-btn-primary"
          >
            Сохранить
          </button>
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-3">
        {groups?.map((g) => (
          <div key={g.id} className="bg-white border rounded-xl p-4">
            <p className="font-medium">{g.name}</p>
            <p className="text-sm text-slate-500 mt-1">
              Скидка {Number(g.discountPercent)}% · Бонусы {Number(g.bonusPercent)}%
            </p>
            <p className="text-sm text-slate-500">
              Порог: {formatMoney(g.minTotalSpent)} · {g._count?.customers ?? 0} клиентов
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
