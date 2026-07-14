'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

interface Order {
  id: string;
  status: string;
  type: string;
  total: number;
  createdAt: string;
  outlet: { name: string };
  cashier?: { firstName: string; lastName: string };
  items: { name: string; quantity: number; total: number }[];
}

interface PaginatedOrders {
  data: Order[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export default function OrdersPage() {
  const { data: result, isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: () => api<PaginatedOrders>('/orders'),
  });

  const orders = result?.data;

  const statusColors: Record<string, string> = {
    PAID: 'bg-green-100 text-green-700',
    DRAFT: 'bg-slate-100 text-slate-700',
    CANCELLED: 'bg-red-100 text-red-700',
    IN_PROGRESS: 'bg-cade-accent/10 text-cade-accent',
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-8">Заказы</h1>
      <div className="space-y-4">
        {isLoading && <p>Загрузка...</p>}
        {orders?.map((order) => (
          <div key={order.id} className="bg-white border rounded-xl p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="font-medium">#{order.id.slice(-8)}</p>
                <p className="text-sm text-slate-500">
                  {order.outlet.name} · {new Date(order.createdAt).toLocaleString('ru')}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-lg">{formatMoney(order.total)}</p>
                <span className={`text-xs px-2 py-1 rounded ${statusColors[order.status] ?? ''}`}>
                  {order.status}
                </span>
              </div>
            </div>
            <div className="text-sm text-slate-600">
              {order.items.map((i) => (
                <div key={i.name} className="flex justify-between py-1">
                  <span>{i.name} × {Number(i.quantity)}</span>
                  <span>{formatMoney(i.total)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
