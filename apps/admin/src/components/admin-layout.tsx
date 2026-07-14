'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  LayoutDashboard,
  Store,
  Users,
  Package,
  Warehouse,
  ShoppingCart,
  Truck,
  BarChart3,
  Settings,
  LogOut,
  Tag,
  Contact,
  Wallet,
  CalendarClock,
  ChefHat,
  QrCode,
  Smartphone,
  ScrollText,
  Menu,
  X,
  PanelLeftClose,
} from 'lucide-react';
import { api, clearTokens } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useRequireAuth, isAuthenticated } from '@/hooks/use-auth';

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Смена',
    items: [
      { href: '/dashboard', label: 'Дашборд', icon: LayoutDashboard },
      { href: '/orders', label: 'Заказы', icon: ShoppingCart },
      { href: '/kitchen', label: 'Кухня', icon: ChefHat },
      { href: '/reservations', label: 'Резервы', icon: CalendarClock },
      { href: '/delivery', label: 'Доставка', icon: Truck },
    ],
  },
  {
    title: 'Ассортимент',
    items: [
      { href: '/catalog', label: 'Каталог', icon: Package },
      { href: '/warehouse', label: 'Склад', icon: Warehouse },
      { href: '/clients', label: 'Клиенты', icon: Contact },
      { href: '/marketing', label: 'Маркетинг', icon: Tag },
      { href: '/qr-menu', label: 'QR-меню', icon: QrCode },
    ],
  },
  {
    title: 'Команда',
    items: [
      { href: '/outlets', label: 'Точки продаж', icon: Store },
      { href: '/users', label: 'Сотрудники', icon: Users },
    ],
  },
  {
    title: 'Аналитика',
    items: [
      { href: '/finance', label: 'Финансы', icon: Wallet },
      { href: '/reports', label: 'Отчёты', icon: BarChart3 },
      { href: '/boss', label: 'Boss', icon: Smartphone },
      { href: '/audit', label: 'Журнал', icon: ScrollText },
    ],
  },
  {
    title: 'Система',
    items: [{ href: '/integrations', label: 'Интеграции', icon: Settings }],
  },
];

const pageTitles: Record<string, string> = Object.fromEntries(
  navGroups.flatMap((g) => g.items.map((i) => [i.href, i.label])),
);

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const ready = useRequireAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const { data: org } = useQuery({
    queryKey: ['organization'],
    queryFn: () => api<{ name: string; slug: string }>('/organizations/me'),
    enabled: isAuthenticated(),
  });

  function logout() {
    clearTokens();
    queryClient.clear();
    router.push('/login');
  }

  const currentTitle =
    Object.entries(pageTitles).find(([href]) => pathname.startsWith(href))?.[1] ?? 'Админ';

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-cade-mute">
          <span className="h-2 w-2 animate-soft-pulse rounded-full bg-cade-accent" />
          Загрузка панели…
        </div>
      </div>
    );
  }

  const sidebar = (
    <aside
      className={cn(
        'relative z-40 flex h-full flex-col border-r border-white/5 bg-cade-ink text-white transition-[width] duration-300',
        collapsed ? 'w-[76px]' : 'w-[272px]',
      )}
    >
      <div className={cn('flex items-center gap-3 border-b border-white/8 px-4 py-5', collapsed && 'justify-center')}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cade-accent font-display text-lg font-bold tracking-tight shadow-[0_0_24px_rgba(26,155,114,0.35)]">
          C
        </div>
        {!collapsed && (
          <div className="min-w-0 animate-fade-up">
            <p className="font-display text-lg font-semibold leading-none tracking-tight">Cade</p>
            <p className="mt-1 truncate text-[11px] uppercase tracking-[0.14em] text-white/40">
              {org?.name ?? 'Admin'}
            </p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                      active
                        ? 'bg-cade-accent text-white shadow-soft'
                        : 'text-white/55 hover:bg-white/6 hover:text-white',
                      collapsed && 'justify-center px-0',
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-white/80" />
                    )}
                    <Icon size={18} className={cn('shrink-0', active ? 'opacity-100' : 'opacity-70 group-hover:opacity-100')} />
                    {!collapsed && <span className="truncate font-medium">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/8 p-3">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className={cn(
            'mb-1 hidden w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/45 transition hover:bg-white/6 hover:text-white lg:flex',
            collapsed && 'justify-center px-0',
          )}
        >
          <PanelLeftClose size={18} className={cn(collapsed && 'rotate-180')} />
          {!collapsed && 'Свернуть'}
        </button>
        <button
          type="button"
          onClick={logout}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/45 transition hover:bg-white/6 hover:text-white',
            collapsed && 'justify-center px-0',
          )}
        >
          <LogOut size={18} />
          {!collapsed && 'Выйти'}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen">
      <div className="sticky top-0 hidden h-screen shrink-0 lg:block">{sidebar}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-cade-ink/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] shadow-lift">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-cade-line/70 bg-white/75 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="rounded-xl border border-cade-line bg-white p-2 text-cade-ink lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Меню"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm text-cade-mute">
                <span className="font-medium text-cade-ink">{currentTitle}</span>
                {org?.name ? <span className="mx-2 text-cade-line">/</span> : null}
                {org?.name}
              </p>
            </div>
          </div>
          {org && (
            <div className="flex max-w-[50%] items-center gap-2 rounded-full border border-cade-line/80 bg-cade-fog/80 px-3 py-1.5">
              <span className="hidden text-[11px] font-semibold uppercase tracking-[0.12em] text-cade-mute sm:inline">
                org
              </span>
              <code className="cade-chip border border-cade-line/60 bg-white">{org.slug}</code>
            </div>
          )}
        </header>

        <main className="flex-1 overflow-auto">
          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
