'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface Reservation {
  id: string;
  guestName: string;
  phone: string;
  guestsCount: number;
  reservedAt: string;
  status: string;
  outlet?: { name: string };
  table?: { name: string } | null;
}

const STATUS_LABEL: Record<string, string> = {
  NEW: 'Новая', CONFIRMED: 'Подтверждена', SEATED: 'Гости за столом',
  COMPLETED: 'Завершена', CANCELLED: 'Отменена', NO_SHOW: 'Не пришли',
};
const NEXT_STATUS = ['NEW', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

export default function ReservationsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ outletId: '', guestName: '', phone: '', guestsCount: '2', reservedAt: '' });

  const { data: reservations } = useQuery({
    queryKey: ['reservations'],
    queryFn: () => api<Reservation[]>('/reservations'),
  });
  const { data: outlets } = useQuery({
    queryKey: ['outlets'],
    queryFn: () => api<{ id: string; name: string }[]>('/outlets'),
  });

  const create = useMutation({
    mutationFn: () =>
      api('/reservations', {
        method: 'POST',
        body: JSON.stringify({
          outletId: form.outletId,
          guestName: form.guestName,
          phone: form.phone,
          guestsCount: Number(form.guestsCount) || 2,
          reservedAt: new Date(form.reservedAt).toISOString(),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reservations'] });
      setForm({ outletId: '', guestName: '', phone: '', guestsCount: '2', reservedAt: '' });
      setShowForm(false);
    },
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/reservations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reservations'] }),
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">Резервы столов</h1>
        <button onClick={() => setShowForm((v) => !v)}
          className="cade-btn-primary">
          {showForm ? 'Отмена' : '+ Новый резерв'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white border rounded-xl p-4 mb-6 grid md:grid-cols-5 gap-3">
          <select className="border rounded-lg px-3 py-2 text-sm" value={form.outletId}
            onChange={(e) => setForm({ ...form, outletId: e.target.value })}>
            <option value="">Точка</option>
            {outlets?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Гость"
            value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Телефон"
            value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm" placeholder="Гостей" type="number"
            value={form.guestsCount} onChange={(e) => setForm({ ...form, guestsCount: e.target.value })} />
          <input className="border rounded-lg px-3 py-2 text-sm" type="datetime-local"
            value={form.reservedAt} onChange={(e) => setForm({ ...form, reservedAt: e.target.value })} />
          <button disabled={!form.outletId || !form.guestName || !form.phone || !form.reservedAt || create.isPending}
            onClick={() => create.mutate()}
            className="cade-btn-primary">Сохранить</button>
        </div>
      )}

      <div className="space-y-3">
        {reservations?.length === 0 && <p className="text-slate-500">Резервов нет</p>}
        {reservations?.map((r) => (
          <div key={r.id} className="bg-white border rounded-xl p-4 flex justify-between items-center">
            <div>
              <p className="font-medium">{r.guestName} · {r.guestsCount} гостей</p>
              <p className="text-sm text-slate-500">
                {new Date(r.reservedAt).toLocaleString('ru')} · {r.outlet?.name}
                {r.table ? ` · ${r.table.name}` : ''} · {r.phone}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm px-2 py-1 rounded bg-slate-100 text-slate-700">
                {STATUS_LABEL[r.status] ?? r.status}
              </span>
              <select
                className="border rounded-lg px-2 py-1 text-sm"
                value={r.status}
                onChange={(e) => setStatus.mutate({ id: r.id, status: e.target.value })}
              >
                {NEXT_STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
