'use client';

import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { getTokens } from '@/lib/api';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

interface Props {
  value?: string;
  onChange: (url: string) => void;
}

export function ImageUpload({ value, onChange }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  async function upload(file: File) {
    setLoading(true);
    try {
      const tokens = getTokens();
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${API_URL}/api/v1/storage/upload`, {
        method: 'POST',
        headers: tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      onChange(data.url);
    } catch (e) {
      alert(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      {value && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="w-16 h-16 rounded-lg object-cover border" />
      )}
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={loading}
        className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-slate-50"
      >
        <Upload size={16} />
        {loading ? 'Загрузка…' : 'Загрузить фото'}
      </button>
    </div>
  );
}
