'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Banknote, Receipt, TrendingUp, ShoppingBag, Package, TriangleAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { isAuthenticated } from '@/hooks/use-auth';

interface Totals {
  revenue: number;
  profit: number;
  orders: number;
  averageCheck: number;
}

export default function BossPage() {
  const authed = isAuthenticated();

  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery({
    queryKey: ['boss-dashboard'],
    queryFn: () =>
      api<{
        todayOrders: number;
        todayRevenue: number;
        totalProducts: number;
        lowStockCount: number;
      }>('/reports/dashboard'),
    enabled: authed,
    refetchInterval: 30000,
  });

  const { data: salesByDay, isLoading: salesLoading } = useQuery({
    queryKey: ['boss-sales-7'],
    queryFn: () => api<{ date: string; revenue: number; count: number }[]>('/reports/sales-by-day?days=7'),
    enabled: authed,
  });

  const { data: topProducts, isLoading: topLoading } = useQuery({
    queryKey: ['boss-top-products'],
    queryFn: () =>
      api<{ productId: string; name: string; quantity: number; revenue: number }[]>('/reports/top-products'),
    enabled: authed,
  });

  const { data: totals, isLoading: totalsLoading } = useQuery({
    queryKey: ['boss-totals'],
    queryFn: () => api<Totals>('/reports/totals'),
    enabled: authed,
  });

  const chartData = (salesByDay ?? []).map((d) => ({
    ...d,
    label: typeof d.date === 'string' && d.date.length >= 10 ? d.date.slice(5) : String(d.date ?? ''),
  }));

  return (
    <div>
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cade-mute">Мобильная сводка</p>
        <h1 className="cade-page-title mt-1">Boss</h1>
        <p className="cade-page-sub">Ключевые цифры заведения — сегодня и за период</p>
      </div>

      {statsError && (
        <div className="mb-6 rounded-2xl border border-cade-ember/30 bg-cade-ember/10 px-4 py-3 text-sm text-cade-ember">
          Не удалось загрузить сводку. Проверьте API и права роли.
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BossCard
          label="Выручка сегодня"
          value={statsLoading ? '…' : formatMoney(stats?.todayRevenue ?? 0)}
          icon={Banknote}
          tone="accent"
        />
        <BossCard
          label="Заказов сегодня"
          value={statsLoading ? '…' : String(stats?.todayOrders ?? 0)}
          icon={ShoppingBag}
          tone="ink"
        />
        <BossCard
          label="Прибыль"
          value={totalsLoading ? '…' : formatMoney(totals?.profit ?? 0)}
          icon={TrendingUp}
          tone="ember"
        />
        <BossCard
          label="Средний чек"
          value={totalsLoading ? '…' : formatMoney(totals?.averageCheck ?? 0)}
          icon={Receipt}
          tone="ink"
        />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-5">
        <div className="cade-panel p-5 xl:col-span-3">
          <h2 className="font-display text-lg font-semibold tracking-tight">Продажи за 7 дней</h2>
          <p className="mb-4 text-sm text-cade-mute">Выручка по дням</p>
          {salesLoading ? (
            <p className="py-16 text-center text-cade-mute">Загрузка…</p>
          ) : chartData.length === 0 ? (
            <p className="py-16 text-center text-cade-mute">Пока нет оплаченных заказов</p>
          ) : (
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5d8e0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5c6775' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#5c6775' }} width={44} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #d5d8e0',
                      boxShadow: '0 10px 30px -12px rgba(14,17,22,0.18)',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#0b6e4f" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="cade-panel p-5 xl:col-span-2">
          <h2 className="font-display text-lg font-semibold tracking-tight">Итоги</h2>
          <p className="mb-4 text-sm text-cade-mute">Общие показатели</p>
          <div className="space-y-3">
            <TotalRow label="Общая выручка" value={totalsLoading ? '…' : formatMoney(totals?.revenue ?? 0)} />
            <TotalRow label="Всего заказов" value={totalsLoading ? '…' : String(totals?.orders ?? 0)} />
            <TotalRow
              label="Товаров в каталоге"
              value={statsLoading ? '…' : String(stats?.totalProducts ?? 0)}
              icon={Package}
            />
            <TotalRow
              label="Низкий остаток"
              value={statsLoading ? '…' : String(stats?.lowStockCount ?? 0)}
              warn={!!stats?.lowStockCount}
              icon={TriangleAlert}
            />
          </div>
        </div>
      </div>

      <div className="cade-panel p-5">
        <h2 className="font-display text-lg font-semibold tracking-tight">Топ товаров</h2>
        <p className="mb-4 text-sm text-cade-mute">По выручке</p>
        {topLoading ? (
          <p className="py-10 text-center text-cade-mute">Загрузка…</p>
        ) : !topProducts?.length ? (
          <p className="py-10 text-center text-cade-mute">Нет данных — появятся после первых продаж</p>
        ) : (
          <div className="divide-y divide-cade-line/60">
            {topProducts.map((p, i) => (
              <div key={`${p.productId}-${i}`} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cade-accent/10 text-sm font-bold text-cade-accent">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="text-sm text-cade-mute">{Number(p.quantity)} шт.</p>
                </div>
                <p className="shrink-0 font-semibold text-cade-accent">{formatMoney(Number(p.revenue ?? 0))}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BossCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof Banknote;
  tone: 'accent' | 'ember' | 'ink';
}) {
  const tones = {
    accent: 'bg-cade-accent text-white',
    ember: 'bg-cade-ember text-white',
    ink: 'bg-cade-ink text-white',
  };
  const iconTone = {
    accent: 'bg-white/15',
    ember: 'bg-white/15',
    ink: 'bg-white/10',
  };
  return (
    <div className={`rounded-2xl p-5 shadow-soft ${tones[tone]}`}>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-white/70">{label}</p>
        <span className={`rounded-xl p-2 ${iconTone[tone]}`}>
          <Icon size={16} />
        </span>
      </div>
      <p className="font-display text-2xl font-semibold leading-tight tracking-tight">{value}</p>
    </div>
  );
}

function TotalRow({
  label,
  value,
  warn,
  icon: Icon,
}: {
  label: string;
  value: string;
  warn?: boolean;
  icon?: typeof Package;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-cade-fog/70 px-3 py-3">
      <span className="flex items-center gap-2 text-sm text-cade-mute">
        {Icon ? <Icon size={14} className={warn ? 'text-amber-600' : ''} /> : null}
        {label}
      </span>
      <span className={`font-semibold ${warn ? 'text-amber-700' : 'text-cade-ink'}`}>{value}</span>
    </div>
  );
}
