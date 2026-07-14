import { useState } from 'react';
import { login } from './api';

interface Props {
  onSuccess: () => void;
}

const SLUG_KEY = 'cade_org_slug';

export function Login({ onSuccess }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [slug, setSlug] = useState(() => localStorage.getItem(SLUG_KEY) ?? '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password, slug.trim() || undefined);
      if (slug.trim()) localStorage.setItem(SLUG_KEY, slug.trim());
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-stage">
      <div className="login-aura" aria-hidden />
      <form className="login-panel" onSubmit={handleSubmit}>
        <p className="login-brand">Cade</p>
        <h1>Касса</h1>
        <p className="login-sub">Откройте смену и принимайте заказы</p>
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </label>
        <label>
          Пароль
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
          />
        </label>
        <label>
          Код организации
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="необязательно, если одно кафе"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn-pay-glow touch" disabled={loading}>
          {loading ? 'Вход…' : 'Войти в смену'}
        </button>
      </form>
    </div>
  );
}
