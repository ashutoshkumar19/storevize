import { APP_IDENTITY } from '../../../shared/constants';

const SESSION_TOKEN_KEY = 'storevize_auth_token_v1';

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

let memoryAuthToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${APP_IDENTITY.API_BASE_PATH}${path}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const errObj = data as { message?: string | string[]; error?: string };
    const msg = Array.isArray(errObj.message)
      ? errObj.message[0]
      : errObj.message || errObj.error || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export function getStorefrontLaunchUrl(slug: string, customDomain?: string): string {
  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
  if (!isLocalHost && customDomain && customDomain.trim()) {
    const clean = customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return `https://${clean}`;
  }
  const envOrigin = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_STOREFRONT_ORIGIN;
  if (envOrigin && envOrigin.trim()) {
    return `${envOrigin.trim().replace(/\/+$/, '')}/?store=${encodeURIComponent(slug)}`;
  }
  const sfPort = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_STOREFRONT_PORT || '3100';
  const proto = window.location.protocol;
  return `${proto}//${host}:${sfPort}/?store=${encodeURIComponent(slug)}`;
}

export async function uploadStoreMedia(
  storeId: string,
  file: File,
): Promise<{ url: string; storage: string; mediaType?: 'image' | 'video' }> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(file);
  });
  return apiRequest<{ url: string; storage: string; mediaType?: 'image' | 'video' }>(`/stores/${storeId}/catalog/media`, {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || 'image/png',
      dataBase64,
    }),
  });
}

export async function uploadStoreImage(storeId: string, file: File): Promise<{ url: string; storage: string }> {
  return uploadStoreMedia(storeId, file);
}
