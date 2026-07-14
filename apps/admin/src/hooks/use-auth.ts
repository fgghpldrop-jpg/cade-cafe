'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTokens } from '@/lib/api';

export function useRequireAuth() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getTokens()) {
      router.replace('/login');
      return;
    }
    setReady(true);
  }, [router]);

  return ready;
}

export function isAuthenticated(): boolean {
  return getTokens() !== null;
}
