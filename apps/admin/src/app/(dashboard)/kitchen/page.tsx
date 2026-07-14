'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Outlet {
  id: string;
  name: string;
}

interface KitchenItem {
  id: string;
  name: string;
  quantity: number | string;
  kitchenStatus: string;
  product: { id: string; name: string };
}

interface KitchenTicket {
  id: string;
  createdAt: string;
  table?: { name: string } | null;
  items: KitchenItem[];
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает',
  COOKING: 'Готовится',
  READY: 'Готово',
  SERVED: 'Подано',
};

function urgencyClass(createdAt: string) {
  const minutes = (Date.now() - new Date(createdAt).getTime()) / 60000;
  if (minutes >= 20) return 'bg-slate-900 text-white';
  if (minutes >= 10) return 'bg-slate-800 text-white';
  return 'bg-slate-700 text-white';
}

export default function KitchenPage() {
  const qc = useQueryClient();
  const [outletId, setOutletId] = useState('');

  const { data: outlets } = useQuery({
    queryKey: ['outlets'],
    queryFn: () => api<Outlet[]>('/outlets'),
  });

  useEffect(() => {
    if (!outletId && outlets?.length) setOutletId(outlets[0].id);
  }, [outlets, outletId]);

  const { data: tickets, isLoading } = useQuery({
    queryKey: ['kitchen-tickets', outletId],
    queryFn: () => api<KitchenTicket[]>(`/kitchen/tickets?outletId=${outletId}`),
    enabled: !!outletId,
    refetchInterval: 5000,
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/kitchen/items/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['kitchen-tickets', outletId] }),
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h1 className="text-2xl font-bold">Кухня</h1>
        <select
          value={outletId}
          onChange={(e) => setOutletId(e.target.value)}
          className="border rounded-lg px-4 py-2 bg-white min-w-[200px]"
        >
          {outlets?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading && <p className="text-slate-500">Загрузка заказов…</p>}

      {!isLoading && tickets?.length === 0 && (
        <div className="bg-white border rounded-xl p-12 text-center text-slate-500">
          Нет активных позиций на кухне
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {tickets?.map((ticket) => (
          <div key={ticket.id} className="bg-white border rounded-xl overflow-hidden shadow-sm">
            <div className={cn('px-5 py-4', urgencyClass(ticket.createdAt))}>
              <div className="flex justify-between items-start gap-3">
                <div>
                  <p className="font-bold text-lg">
                    {ticket.table?.name ? `Стол ${ticket.table.name}` : `Заказ #${ticket.id.slice(-6)}`}
                  </p>
                  <p className="text-sm opacity-80 mt-0.5">
                    {new Date(ticket.createdAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span className="text-xs bg-white/15 px-2 py-1 rounded">
                  {ticket.items.length} поз.
                </span>
              </div>
            </div>

            <div className="divide-y">
              {ticket.items.map((item) => (
                <div key={item.id} className="p-4">
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div>
                      <p className="font-medium">{item.product.name}</p>
                      <p className="text-sm text-slate-500">× {Number(item.quantity)}</p>
                    </div>
                    <span className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-600 shrink-0">
                      {STATUS_LABEL[item.kitchenStatus] ?? item.kitchenStatus}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['COOKING', 'READY', 'SERVED'] as const).map((status) => {
                      const labels = { COOKING: 'Готовится', READY: 'Готово', SERVED: 'Подано' };
                      const active = item.kitchenStatus === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={updateStatus.isPending}
                          onClick={() => updateStatus.mutate({ id: item.id, status })}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-sm font-medium transition',
                            active
                              ? 'bg-cade-accent text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                          )}
                        >
                          {labels[status]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
