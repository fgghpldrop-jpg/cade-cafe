'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api, getTokens } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

interface Totals {
  revenue: number;
  discounts: number;
  profit: number;
  orders: number;
  averageCheck: number;
  byPaymentType: { paymentType: string; amount: number }[];
}

interface RealizationRow {
  productId: string;
  name: string;
  quantity: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
}

interface AbcRow extends RealizationRow {
  revenueShare: number;
  cumulativeShare: number;
  class: string;
}

interface EmployeeRow {
  cashier?: { firstName: string; lastName: string };
  revenue: number;
  orders: number;
}

interface CustomerRow {
  customer?: { name: string; phone?: string };
  revenue: number;
  orders: number;
}

interface CategoryRow {
  name: string;
  revenue: number;
  count: number;
}

const TABS = [
  { id: 'totals', label: 'Итоги' },
  { id: 'realization', label: 'Реализация' },
  { id: 'abc', label: 'ABC' },
  { id: 'employees', label: 'Сотрудники' },
  { id: 'customers', label: 'Клиенты' },
  { id: 'categories', label: 'Категории' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const ABC_COLOR: Record<string, string> = {
  A: 'bg-green-100 text-green-700',
  B: 'bg-yellow-100 text-yellow-700',
  C: 'bg-red-100 text-red-700',
};

async function downloadExport(path: string, filename: string) {
  const tokens = getTokens();
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    headers: tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {},
  });
  if (!res.ok) throw new Error(await res.text());
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [tab, setTab] = useState<TabId>('totals');
  const [exporting, setExporting] = useState<string | null>(null);

  const { data: totals } = useQuery({
    queryKey: ['rep-totals'],
    queryFn: () => api<Totals>('/reports/totals'),
  });
  const { data: realization } = useQuery({
    queryKey: ['rep-realization'],
    queryFn: () => api<RealizationRow[]>('/reports/realization'),
  });
  const { data: abc } = useQuery({
    queryKey: ['rep-abc'],
    queryFn: () => api<AbcRow[]>('/reports/abc'),
  });
  const { data: byEmployees } = useQuery({
    queryKey: ['rep-employees'],
    queryFn: () => api<EmployeeRow[]>('/reports/by-employees'),
    enabled: tab === 'employees',
  });
  const { data: byCustomers } = useQuery({
    queryKey: ['rep-customers'],
    queryFn: () => api<CustomerRow[]>('/reports/by-customers'),
    enabled: tab === 'customers',
  });
  const { data: byCategories } = useQuery({
    queryKey: ['rep-categories'],
    queryFn: () => api<CategoryRow[]>('/reports/by-categories'),
    enabled: tab === 'categories',
  });

  async function handleExport(type: 'realization' | 'abc') {
    setExporting(type);
    try {
      await downloadExport(
        `/reports/export/${type}`,
        type === 'abc' ? 'abc.csv' : 'realization.csv',
      );
    } catch (e) {
      alert(String(e));
    } finally {
      setExporting(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Отчёты</h1>

      <div className="flex flex-wrap gap-2 mb-8 border-b pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-t-lg text-sm font-medium transition ${
              tab === t.id
                ? 'bg-white border border-b-white -mb-px text-cade-accent'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'totals' && (
        <>
          <div className="grid md:grid-cols-5 gap-4 mb-8">
            <Kpi label="Выручка" value={formatMoney(totals?.revenue ?? 0)} />
            <Kpi label="Прибыль" value={formatMoney(totals?.profit ?? 0)} />
            <Kpi label="Скидки" value={formatMoney(totals?.discounts ?? 0)} />
            <Kpi label="Заказов" value={String(totals?.orders ?? 0)} />
            <Kpi label="Средний чек" value={formatMoney(totals?.averageCheck ?? 0)} />
          </div>
          {totals?.byPaymentType?.length ? (
            <div className="flex flex-wrap gap-3">
              {totals.byPaymentType.map((p) => (
                <div key={p.paymentType} className="bg-white border rounded-xl px-4 py-3">
                  <span className="text-sm text-slate-500">{p.paymentType}: </span>
                  <span className="font-medium">{formatMoney(p.amount)}</span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}

      {tab === 'realization' && (
        <>
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() => handleExport('realization')}
              disabled={exporting === 'realization'}
              className="inline-flex items-center gap-2 px-4 py-2 border rounded-lg text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={16} />
              {exporting === 'realization' ? 'Экспорт…' : 'Экспорт CSV'}
            </button>
          </div>
          <ReportTable
            columns={['Товар', 'Кол-во', 'Выручка', 'Прибыль', 'Маржа']}
            rows={realization?.map((r) => [
              r.name,
              String(r.quantity),
              formatMoney(r.revenue),
              formatMoney(r.profit),
              `${r.margin}%`,
            ])}
          />
        </>
      )}

      {tab === 'abc' && (
        <>
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() => handleExport('abc')}
              disabled={exporting === 'abc'}
              className="inline-flex items-center gap-2 px-4 py-2 border rounded-lg text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={16} />
              {exporting === 'abc' ? 'Экспорт…' : 'Экспорт CSV'}
            </button>
          </div>
          <div className="bg-white border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="text-left p-3">Товар</th>
                  <th className="text-right p-3">Доля выручки</th>
                  <th className="text-right p-3">Накопл.</th>
                  <th className="text-center p-3">Класс</th>
                </tr>
              </thead>
              <tbody>
                {abc?.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-3 text-slate-500">
                      Нет данных
                    </td>
                  </tr>
                )}
                {abc?.map((r) => (
                  <tr key={r.productId} className="border-b">
                    <td className="p-3">{r.name}</td>
                    <td className="p-3 text-right">{r.revenueShare}%</td>
                    <td className="p-3 text-right">{r.cumulativeShare}%</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${ABC_COLOR[r.class]}`}>
                        {r.class}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'employees' && (
        <ReportTable
          columns={['Сотрудник', 'Заказов', 'Выручка']}
          rows={byEmployees?.map((r) => [
            r.cashier ? `${r.cashier.firstName} ${r.cashier.lastName}` : '—',
            String(r.orders),
            formatMoney(r.revenue),
          ])}
        />
      )}

      {tab === 'customers' && (
        <ReportTable
          columns={['Клиент', 'Телефон', 'Заказов', 'Выручка']}
          rows={byCustomers?.map((r) => [
            r.customer?.name ?? '—',
            r.customer?.phone ?? '—',
            String(r.orders),
            formatMoney(r.revenue),
          ])}
        />
      )}

      {tab === 'categories' && (
        <ReportTable
          columns={['Категория', 'Позиций', 'Выручка']}
          rows={byCategories?.map((r) => [r.name, String(r.count), formatMoney(r.revenue)])}
        />
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border rounded-xl p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-xl font-bold mt-1">{value}</p>
    </div>
  );
}

function ReportTable({ columns, rows }: { columns: string[]; rows?: string[][] }) {
  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className={`p-3 ${col === columns[0] ? 'text-left' : 'text-right'}`}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!rows?.length && (
            <tr>
              <td colSpan={columns.length} className="p-3 text-slate-500">
                Нет данных
              </td>
            </tr>
          )}
          {rows?.map((row, i) => (
            <tr key={i} className="border-b">
              {row.map((cell, j) => (
                <td key={j} className={`p-3 ${j === 0 ? 'text-left' : 'text-right'}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
