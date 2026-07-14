'use client';

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Btn, Field, Input } from '@/components/ui/form';

interface IntegrationConfig {
  id: string;
  provider: string;
  isActive: boolean;
  config: Record<string, unknown>;
}

type ProviderKey = 'OPLATI' | 'SMS_BY' | 'FISCAL_NASTOYASHAYA' | 'ONE_C';

const PROVIDERS: {
  key: ProviderKey;
  name: string;
  hint: string;
  fields: { key: string; label: string; placeholder?: string }[];
}[] = [
  {
    key: 'OPLATI',
    name: 'Оплати',
    hint: 'Статический QR или динамический режим',
    fields: [
      { key: 'mode', label: 'Режим (static / dynamic)', placeholder: 'static' },
      { key: 'staticQr', label: 'Static QR / payload', placeholder: 'QR payload' },
    ],
  },
  {
    key: 'SMS_BY',
    name: 'SMS.by',
    hint: 'OTP и уведомления',
    fields: [
      { key: 'token', label: 'API token', placeholder: 'token' },
      { key: 'alphaName', label: 'Alpha name', placeholder: 'Cade' },
    ],
  },
  {
    key: 'FISCAL_NASTOYASHAYA',
    name: 'Настоящая Цифровая',
    hint: 'Адрес фискального сервиса',
    fields: [{ key: 'address', label: 'Адрес API', placeholder: 'https://...' }],
  },
  {
    key: 'ONE_C',
    name: '1С',
    hint: 'Параметры обмена (базовый URL / логин)',
    fields: [
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://1c.example' },
      { key: 'login', label: 'Логин', placeholder: 'обмен' },
    ],
  },
];

function emptyFields(key: ProviderKey): Record<string, string> {
  const p = PROVIDERS.find((x) => x.key === key)!;
  const out: Record<string, string> = {};
  for (const f of p.fields) out[f.key] = '';
  return out;
}

export default function IntegrationsPage() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');

  const { data: configs } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => api<IntegrationConfig[]>('/integrations'),
  });

  useEffect(() => {
    if (!configs) return;
    const nextDrafts: Record<string, Record<string, string>> = {};
    const nextActive: Record<string, boolean> = {};
    for (const p of PROVIDERS) {
      const cfg = configs.find((c) => c.provider === p.key);
      const base = emptyFields(p.key);
      if (cfg?.config) {
        for (const f of p.fields) {
          const v = cfg.config[f.key];
          base[f.key] = v != null ? String(v) : '';
        }
      }
      nextDrafts[p.key] = base;
      nextActive[p.key] = cfg?.isActive ?? false;
    }
    setDrafts(nextDrafts);
    setActive(nextActive);
  }, [configs]);

  const upsert = useMutation({
    mutationFn: ({ provider, config, isActive }: {
      provider: string;
      config: Record<string, unknown>;
      isActive: boolean;
    }) =>
      api(`/integrations/${provider}`, {
        method: 'POST',
        body: JSON.stringify({ config, isActive }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['integrations'] });
      setMessage('Сохранено');
      setTimeout(() => setMessage(''), 2500);
    },
  });

  function save(provider: ProviderKey) {
    const fields = drafts[provider] ?? emptyFields(provider);
    const config: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v.trim()) config[k] = v.trim();
    }
    upsert.mutate({
      provider,
      config,
      isActive: active[provider] ?? true,
    });
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold">Интеграции (BY)</h1>
          <p className="text-sm text-slate-500 mt-1">Оплати, SMS, фискализация, 1С</p>
        </div>
        {message && <span className="text-sm text-green-600">{message}</span>}
      </div>

      <div className="grid gap-4">
        {PROVIDERS.map((p) => {
          const cfg = configs?.find((c) => c.provider === p.key);
          const draft = drafts[p.key] ?? emptyFields(p.key);
          return (
            <div key={p.key} className="bg-white border rounded-xl p-6">
              <div className="flex justify-between items-start mb-4 gap-3">
                <div>
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="text-sm text-slate-500">{p.hint}</p>
                </div>
                <span
                  className={`text-sm px-2 py-1 rounded ${
                    cfg?.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {cfg?.isActive ? 'Активно' : 'Выкл'}
                </span>
              </div>

              <div className="grid md:grid-cols-2 gap-3 mb-4">
                {p.fields.map((f) => (
                  <Field key={f.key} label={f.label}>
                    <Input
                      value={draft[f.key] ?? ''}
                      placeholder={f.placeholder}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.key]: { ...(prev[p.key] ?? emptyFields(p.key)), [f.key]: e.target.value },
                        }))
                      }
                    />
                  </Field>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={active[p.key] ?? false}
                    onChange={(e) =>
                      setActive((prev) => ({ ...prev, [p.key]: e.target.checked }))
                    }
                  />
                  Включено
                </label>
                <Btn onClick={() => save(p.key)} disabled={upsert.isPending}>
                  Сохранить
                </Btn>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
