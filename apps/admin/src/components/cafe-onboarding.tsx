'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { isAuthenticated } from '@/hooks/use-auth';
import { CheckCircle2, ClipboardList } from 'lucide-react';

export function CafeOnboarding() {
  const authed = isAuthenticated();

  const { data: org } = useQuery({
    queryKey: ['organization'],
    queryFn: () =>
      api<{ name: string; slug: string; _count?: { products: number } }>('/organizations/me'),
    enabled: authed,
  });

  const { data: stats } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<{ totalProducts: number }>('/reports/dashboard'),
    enabled: authed,
  });

  const products = stats?.totalProducts ?? 0;
  if (!org || products > 5) return null;

  return (
    <div className="mb-8 overflow-hidden rounded-2xl border border-cade-accent/20 bg-gradient-to-br from-white via-white to-cade-accent/5 shadow-soft">
      <div className="flex flex-wrap items-start gap-4 border-b border-cade-line/60 px-6 py-5">
        <span className="rounded-xl bg-cade-accent/10 p-2.5 text-cade-accent">
          <ClipboardList size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-cade-ink">
            Запуск кафе — чеклист
          </h2>
          <p className="mt-1 text-sm text-cade-mute">
            Код организации для кассы:{' '}
            <code className="cade-chip border border-cade-line bg-white text-cade-ink">{org.slug}</code>
          </p>
        </div>
      </div>
      <ol className="space-y-0 divide-y divide-cade-line/50 px-2 py-1 text-sm text-cade-ink">
        {[
          <>
            Положите <strong>Меню.xlsx</strong> в «Загрузки» и запустите{' '}
            <code className="cade-chip">3-ImportMenu.bat</code>
          </>,
          <>
            <Link href="/users" className="font-semibold text-cade-accent hover:underline">
              Сотрудники
            </Link>
            {' — '}создайте кассира с ролью «Кассир»
          </>,
          <>
            <Link href="/integrations" className="font-semibold text-cade-accent hover:underline">
              Интеграции
            </Link>
            {' — '}фискализация (Настоящая Цифровая), если нужна
          </>,
          <>
            Откройте <strong>Cade POS</strong> → войдите кассиром → откройте смену
          </>,
        ].map((item, i) => (
          <li key={i} className="flex items-start gap-3 px-4 py-3">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-cade-accent/50" />
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
