'use client';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="cade-panel mx-auto max-w-lg p-8 text-center">
      <h2 className="font-display text-xl font-semibold">Ошибка раздела</h2>
      <p className="mt-2 text-sm text-cade-mute">{error.message || 'Что-то пошло не так'}</p>
      <button type="button" onClick={reset} className="cade-btn-primary mt-6">
        Повторить
      </button>
    </div>
  );
}
