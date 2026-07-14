'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { isAuthenticated } from '@/hooks/use-auth';
import { CafeOnboarding } from '@/components/cafe-onboarding';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ShoppingBag, Banknote, Package, TriangleAlert } from 'lucide-react';

export default function DashboardPage() {
  const authed = isAuthenticated();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () =>
      api<{
        todayOrders: number;
        todayRevenue: number;
        totalProducts: number;
        lowStockCount: number;
      }>('/reports/dashboard'),
    enabled: authed,
  });

  const { data: salesByDay, isLoading: salesLoading } = useQuery({
    queryKey: ['sales-by-day'],
    queryFn: () => api<{ date: string; revenue: number; count: number }[]>('/reports/sales-by-day'),
    enabled: authed,
  });

  const { data: org, isLoading: orgLoading } = useQuery({
    queryKey: ['organization'],
    queryFn: () =>
      api<{ name: string; slug: string; subscription?: { plan: string; status: string } }>(
        '/organizations/me',
      ),
    enabled: authed,
  });

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cade-mute">Сводка дня</p>
          <h1 className="cade-page-title mt-1">Дашборд</h1>
          <p className="cade-page-sub">
            {orgLoading ? 'Загрузка…' : org?.name}
            {org?.subscription?.plan && (
              <span className="ml-2 cade-chip">{org.subscription.plan}</span>
            )}
          </p>
        </div>
      </div>

      <CafeOnboarding />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Заказов сегодня"
          value={String(stats?.todayOrders ?? 0)}
          loading={statsLoading}
          icon={ShoppingBag}
          tone="accent"
        />
        <StatCard
          title="Выручка сегодня"
          value={formatMoney(stats?.todayRevenue ?? 0)}
          loading={statsLoading}
          icon={Banknote}
          tone="ember"
        />
        <StatCard
          title="Товаров"
          value={String(stats?.totalProducts ?? 0)}
          loading={statsLoading}
          icon={Package}
          tone="ink"
        />
        <StatCard
          title="Низкий остаток"
          value={String(stats?.lowStockCount ?? 0)}
          loading={statsLoading}
          icon={TriangleAlert}
          tone="warn"
        />
      </div>

      <div className="cade-panel p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">Продажи за 30 дней</h2>
            <p className="text-sm text-cade-mute">Выручка по дням</p>
          </div>
        </div>
        {salesLoading ? (
          <p className="py-24 text-center text-cade-mute">Загрузка…</p>
        ) : !(salesByDay?.length) ? (
          <p className="py-24 text-center text-cade-mute">Пока нет данных по продажам</p>
        ) : (
          <div className="h-[300px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={salesByDay ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d5d8e0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5c6775' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#5c6775' }} axisLine={false} tickLine={false} />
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
    </div>
  );
}

function StatCard({
  title,
  value,
  loading,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  loading?: boolean;
  icon: typeof ShoppingBag;
  tone: 'accent' | 'ember' | 'ink' | 'warn';
}) {
  const tones = {
    accent: 'bg-cade-accent/10 text-cade-accent',
    ember: 'bg-cade-ember/10 text-cade-ember',
    ink: 'bg-cade-ink/5 text-cade-ink',
    warn: 'bg-amber-500/10 text-amber-700',
  };
  return (
    <div className="cade-panel group p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-cade-mute">{title}</p>
        <span className={`rounded-xl p-2 ${tones[tone]}`}>
          <Icon size={16} />
        </span>
      </div>
      <p className="mt-3 font-display text-2xl font-semibold tracking-tight">
        {loading ? '…' : value}
      </p>
    </div>
  );
}
