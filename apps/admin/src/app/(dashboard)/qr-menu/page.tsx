'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { api } from '@/lib/api';
import { ImageUpload } from '@/components/ui/image-upload';

interface Outlet {
  id: string;
  name: string;
}

interface Organization {
  slug: string;
  name: string;
  menuLogoUrl?: string | null;
  menuPrimaryColor?: string;
  menuShowPrices?: boolean;
}

export default function QrMenuPage() {
  const qc = useQueryClient();
  const [outletId, setOutletId] = useState('');
  const [menuLogoUrl, setMenuLogoUrl] = useState('');
  const [menuPrimaryColor, setMenuPrimaryColor] = useState('#2563eb');
  const [menuShowPrices, setMenuShowPrices] = useState(true);
  const [saved, setSaved] = useState(false);

  const { data: org, isLoading: orgLoading } = useQuery({
    queryKey: ['organization'],
    queryFn: () => api<Organization>('/organizations/me'),
  });

  const { data: outlets } = useQuery({
    queryKey: ['outlets'],
    queryFn: () => api<Outlet[]>('/outlets'),
  });

  useEffect(() => {
    if (org) {
      setMenuLogoUrl(org.menuLogoUrl ?? '');
      setMenuPrimaryColor(org.menuPrimaryColor ?? '#2563eb');
      setMenuShowPrices(org.menuShowPrices !== false);
    }
  }, [org]);

  useEffect(() => {
    if (!outletId && outlets?.length) setOutletId(outlets[0].id);
  }, [outlets, outletId]);

  const save = useMutation({
    mutationFn: () =>
      api('/organizations/me', {
        method: 'PATCH',
        body: JSON.stringify({ menuLogoUrl, menuPrimaryColor, menuShowPrices }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['organization'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const previewPath = useMemo(() => {
    if (!org?.slug) return '';
    return `/menu/${org.slug}${outletId ? `?outletId=${outletId}` : ''}`;
  }, [org?.slug, outletId]);

  const menuUrl = useMemo(() => {
    if (typeof window === 'undefined' || !previewPath) return '';
    return `${window.location.origin}${previewPath}`;
  }, [previewPath]);

  const qrSrc = menuUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(menuUrl)}`
    : '';

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">QR-меню</h1>
      <p className="text-slate-500 mb-8">Настройка и публикация электронного меню для гостей</p>

      <div className="grid lg:grid-cols-2 gap-8">
        <div className="bg-white border rounded-xl p-6 space-y-6">
          <h2 className="font-semibold">Настройки меню</h2>

          {orgLoading ? (
            <p className="text-slate-500">Загрузка…</p>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Логотип</label>
                <ImageUpload value={menuLogoUrl} onChange={setMenuLogoUrl} />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Основной цвет</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={menuPrimaryColor}
                    onChange={(e) => setMenuPrimaryColor(e.target.value)}
                    className="w-12 h-10 rounded border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={menuPrimaryColor}
                    onChange={(e) => setMenuPrimaryColor(e.target.value)}
                    className="border rounded-lg px-3 py-2 font-mono text-sm flex-1"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={menuShowPrices}
                  onChange={(e) => setMenuShowPrices(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span className="text-sm">Показывать цены в меню</span>
              </label>

              <button
                type="button"
                onClick={() => save.mutate()}
                disabled={save.isPending}
                className="cade-btn-primary"
              >
                {save.isPending ? 'Сохранение…' : saved ? 'Сохранено ✓' : 'Сохранить'}
              </button>
            </>
          )}
        </div>

        <div className="bg-white border rounded-xl p-6 space-y-6">
          <h2 className="font-semibold">QR-код и ссылка</h2>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Точка продаж</label>
            <select
              value={outletId}
              onChange={(e) => setOutletId(e.target.value)}
              className="w-full border rounded-lg px-4 py-2"
            >
              {outlets?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          {menuUrl && (
            <>
              <div className="flex flex-col items-center gap-4 p-6 bg-slate-50 rounded-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrSrc} alt="QR-код меню" width={200} height={200} className="rounded-lg" />
                <p className="text-xs text-slate-500 text-center break-all">{menuUrl}</p>
              </div>

              <Link
                href={previewPath}
                target="_blank"
                className="inline-flex items-center gap-2 text-cade-accent hover:underline text-sm font-medium"
              >
                <ExternalLink size={16} />
                Открыть превью меню
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
