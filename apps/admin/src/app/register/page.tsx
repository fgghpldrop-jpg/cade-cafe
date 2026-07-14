'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { api, setTokens } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    organizationName: '',
    email: '',
    password: '',
    firstName: '',
    lastName: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api<{
        accessToken: string;
        refreshToken: string;
        user: { organization?: { slug?: string; name?: string } };
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      localStorage.setItem('user', JSON.stringify(data.user));
      if (data.user?.organization?.slug) {
        localStorage.setItem('cade_org_slug', data.user.organization.slug);
      }
      queryClient.clear();
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка регистрации');
    } finally {
      setLoading(false);
    }
  }

  const fields = [
    { key: 'organizationName' as const, label: 'Название кафе', type: 'text' },
    { key: 'firstName' as const, label: 'Имя', type: 'text' },
    { key: 'lastName' as const, label: 'Фамилия', type: 'text' },
    { key: 'email' as const, label: 'Email', type: 'email' },
    { key: 'password' as const, label: 'Пароль', type: 'password' },
  ];

  return (
    <div className="relative flex min-h-screen items-center justify-center p-6">
      <div className="pointer-events-none absolute inset-0 bg-cade-mesh opacity-90" />
      <div className="relative w-full max-w-lg animate-fade-up">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cade-accent font-display text-lg font-bold text-white">
            C
          </div>
          <div>
            <p className="font-display text-xl font-semibold leading-none">Cade</p>
            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-cade-mute">Новое заведение</p>
          </div>
        </div>

        <div className="cade-panel p-7 sm:p-8">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Регистрация</h1>
          <p className="mt-1 text-sm text-cade-mute">
            Создадим организацию, точку продаж, зал и роли автоматически.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {fields.map((field) => (
              <div key={field.key}>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-cade-mute">
                  {field.label}
                </label>
                <input
                  type={field.type}
                  value={form[field.key]}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                  className="cade-input"
                  required
                  minLength={field.key === 'password' ? 8 : undefined}
                />
              </div>
            ))}
            {error && (
              <p className="rounded-xl border border-cade-ember/30 bg-cade-ember/10 px-3 py-2 text-sm text-cade-ember">
                {error}
              </p>
            )}
            <button type="submit" disabled={loading} className="cade-btn-primary w-full py-3">
              {loading ? 'Создание…' : 'Создать кафе'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-cade-mute">
            Уже есть аккаунт?{' '}
            <Link href="/login" className="font-semibold text-cade-accent hover:underline">
              Войти
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
