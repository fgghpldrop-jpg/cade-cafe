'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { api, setTokens } from '@/lib/api';

const SLUG_KEY = 'cade_org_slug';

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(SLUG_KEY);
    if (saved) setOrganizationSlug(saved);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api<{
        accessToken: string;
        refreshToken: string;
        user: unknown;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          organizationSlug: organizationSlug || undefined,
        }),
      });
      setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      localStorage.setItem('user', JSON.stringify(data.user));
      if (organizationSlug) localStorage.setItem(SLUG_KEY, organizationSlug);
      queryClient.clear();
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen">
      <div className="relative hidden w-[46%] overflow-hidden bg-cade-ink lg:flex lg:flex-col lg:justify-between p-10 xl:p-14">
        <div className="pointer-events-none absolute inset-0 bg-cade-mesh opacity-80" />
        <div className="pointer-events-none absolute -right-20 top-24 h-72 w-72 rounded-full bg-cade-accent/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 left-10 h-56 w-56 rounded-full bg-cade-ember/20 blur-3xl" />

        <div className="relative">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cade-accent font-display text-xl font-bold text-white shadow-[0_0_32px_rgba(26,155,114,0.45)]">
            C
          </div>
          <p className="mt-8 font-display text-4xl font-semibold leading-tight tracking-tight text-white xl:text-5xl">
            Cade
          </p>
          <p className="mt-3 max-w-sm text-base text-white/55">
            Операционная панель кафе — каталог, склад, команда и отчёты в одном месте.
          </p>
        </div>

        <div className="relative space-y-3 text-sm text-white/45">
          <p className="font-medium text-white/70">Для владельца и менеджера</p>
          <p>Касса — отдельное приложение POS. Склад и меню управляются здесь.</p>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cade-accent font-display text-lg font-bold text-white">
              C
            </div>
            <h1 className="mt-4 font-display text-3xl font-semibold">Cade Admin</h1>
          </div>

          <div className="cade-panel p-7 sm:p-8">
            <h1 className="hidden font-display text-2xl font-semibold tracking-tight lg:block">Вход</h1>
            <p className="mt-1 text-sm text-cade-mute">Панель управления заведением</p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-cade-mute">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="cade-input"
                  required
                  autoComplete="username"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-cade-mute">
                  Пароль
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cade-input"
                  required
                  autoComplete="current-password"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-cade-mute">
                  Код организации
                </label>
                <input
                  type="text"
                  value={organizationSlug}
                  onChange={(e) => setOrganizationSlug(e.target.value)}
                  className="cade-input font-mono"
                  placeholder="необязательно, если кафе одно"
                />
              </div>
              {error && (
                <p className="rounded-xl border border-cade-ember/30 bg-cade-ember/10 px-3 py-2 text-sm text-cade-ember">
                  {error}
                </p>
              )}
              <button type="submit" disabled={loading} className="cade-btn-primary w-full py-3">
                {loading ? 'Вход…' : 'Войти'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-cade-mute">
              Нет аккаунта?{' '}
              <Link href="/register" className="font-semibold text-cade-accent hover:underline">
                Зарегистрировать кафе
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
