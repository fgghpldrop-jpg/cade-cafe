'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { api } from '@/lib/api';
import { isAuthenticated } from '@/hooks/use-auth';

interface AuditUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface AuditLog {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: unknown;
  createdAt: string;
  user?: AuditUser | null;
}

interface Paginated {
  data: AuditLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function AuditPage() {
  const authed = isAuthenticated();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', action, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (action) params.set('action', action);
      params.set('page', String(page));
      params.set('limit', '50');
      return api<Paginated>(`/audit?${params.toString()}`);
    },
    enabled: authed,
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <ScrollText size={24} /> Журнал действий
      </h1>

      <div className="flex gap-3 mb-4">
        <input
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          placeholder="Фильтр по действию (order.pay, shift.close…)"
          className="border rounded-lg px-3 py-2 text-sm flex-1"
        />
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr>
              <th className="p-3">Время</th>
              <th className="p-3">Пользователь</th>
              <th className="p-3">Действие</th>
              <th className="p-3">Сущность</th>
              <th className="p-3">ID</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400">
                  Загрузка...
                </td>
              </tr>
            ) : data?.data.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400">
                  Записей нет
                </td>
              </tr>
            ) : (
              data?.data.map((log) => (
                <tr key={log.id} className="border-t">
                  <td className="p-3 whitespace-nowrap text-slate-500">
                    {new Date(log.createdAt).toLocaleString('ru-RU')}
                  </td>
                  <td className="p-3">
                    {log.user
                      ? `${log.user.firstName} ${log.user.lastName}`
                      : 'Система'}
                  </td>
                  <td className="p-3 font-mono text-xs">{log.action}</td>
                  <td className="p-3">{log.entity}</td>
                  <td className="p-3 font-mono text-xs text-slate-400">
                    {log.entityId ?? '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex gap-2 mt-4">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1 border rounded-lg disabled:opacity-40"
          >
            Назад
          </button>
          <span className="px-3 py-1 text-sm text-slate-500">
            {page} / {data.totalPages}
          </span>
          <button
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 border rounded-lg disabled:opacity-40"
          >
            Вперёд
          </button>
        </div>
      )}
    </div>
  );
}
