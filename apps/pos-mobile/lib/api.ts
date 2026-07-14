const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001';

let accessToken: string | null = null;
let refreshToken: string | null = null;

export function setAuthTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(`${API_URL}/api/v1${path}`, { ...options, headers });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function login(email: string, password: string, organizationSlug: string) {
  const data = await api<{
    accessToken: string;
    refreshToken: string;
    user: { organization: { id: string } };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, organizationSlug }),
  });
  setAuthTokens(data.accessToken, data.refreshToken);
  return data;
}

export { API_URL };
