'use client';

import { cn } from '@/lib/utils';

export function Btn({
  children,
  variant = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}) {
  const styles = {
    primary: 'bg-cade-accent text-white hover:bg-cade-accent-hot shadow-soft',
    secondary: 'bg-cade-fog text-cade-ink hover:bg-cade-line/50 border border-cade-line/80',
    danger: 'bg-cade-ember text-white hover:brightness-95 shadow-soft',
    ghost: 'text-cade-mute hover:bg-cade-fog hover:text-cade-ink',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50',
        styles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: React.ReactNode;
  error?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-[0.08em] text-cade-mute">{label}</span>
      {children}
      {error && <span className="text-xs text-cade-ember">{error}</span>}
    </label>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('cade-input', className)} {...props} />;
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn('cade-input', className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('cade-input', className)} rows={3} {...props} />;
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-6 flex flex-wrap gap-1 rounded-2xl border border-cade-line/80 bg-white/70 p-1 shadow-soft">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={cn(
            'rounded-xl px-4 py-2 text-sm font-semibold transition',
            active === t.id
              ? 'bg-cade-ink text-white shadow-soft'
              : 'text-cade-mute hover:bg-cade-fog hover:text-cade-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
