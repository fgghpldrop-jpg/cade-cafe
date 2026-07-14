const API_URL =
  (typeof window !== 'undefined' && (window as { __CADE_API_URL__?: string }).__CADE_API_URL__) ||
  (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ||
  'http://127.0.0.1:3001';

let accessToken: string | null = localStorage.getItem('accessToken');
let refreshing: Promise<boolean> | null = null;

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
}

export function clearTokens() {
  accessToken = null;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}

export function getAccessToken() {
  return accessToken;
}

async function doRefresh(): Promise<boolean> {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken: string; refreshToken: string };
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res = await fetch(`${API_URL}/api/v1${path}`, { ...options, headers });

  // On 401, try to refresh the access token once and retry the original request.
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (!refreshing) refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
    const ok = await refreshing;
    if (ok) {
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      res = await fetch(`${API_URL}/api/v1${path}`, { ...options, headers });
    }
  }

  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function login(email: string, password: string, organizationSlug?: string) {
  const data = await api<{
    accessToken: string;
    refreshToken: string;
    user?: { organization?: { slug?: string } };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      ...(organizationSlug ? { organizationSlug } : {}),
    }),
  });
  setTokens(data.accessToken, data.refreshToken);
  if (data.user?.organization?.slug) {
    localStorage.setItem('cade_org_slug', data.user.organization.slug);
  }
  return data;
}

export { API_URL };
