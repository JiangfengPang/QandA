const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string> }).env || {};
const API_BASE = viteEnv.VITE_API_BASE || '/api';

let keepaliveBytesInFlight = 0;
function reserveKeepaliveBody(body: string) {
  const bytes = new TextEncoder().encode(body).byteLength;
  if (keepaliveBytesInFlight + bytes > 60 * 1024) return null;
  keepaliveBytesInFlight += bytes;
  return () => { keepaliveBytesInFlight -= bytes; };
}

type ApiResponse<T> = { code: number | string; message: string; data: T };

export class ApiError extends Error {
  status: number;
  code: number | string;
  payload: unknown;

  constructor(message: string, status: number, code: number | string, payload: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

function readCookie(name: string) {
  if (typeof document === 'undefined') return '';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
}

function isUnsafeMethod(method?: string) {
  const value = String(method || 'GET').toUpperCase();
  return !['GET', 'HEAD', 'OPTIONS'].includes(value);
}

export function getToken() {
  return readCookie('qanda_user_csrf') ? 'cookie-session' : '';
}

export function setToken(_token?: string) {
  // JWT 已迁移到 HttpOnly Cookie，前端不再持久化 token。
}

export function clearToken() {
  localStorage.removeItem('qanda_user_token');
}

function handleUserLoginDisabled() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem('qanda:user-login-disabled', '1');
  } catch {
    // Ignore storage failures; redirect still protects the session.
  }
  window.dispatchEvent(new Event('qanda:user-login-disabled'));
  clearToken();
  const path = window.location.pathname;
  if (!path.includes('/login')) {
    window.location.href = '/login?maintenance=1';
  }
}

export function apiUrl(url: string) {
  return `${API_BASE}${url}`;
}

export function postKeepalive(url: string, data?: unknown) {
  const headers = new Headers();
  headers.set('X-Qanda-Client', 'user');
  headers.set('Content-Type', 'application/json');

  const csrfToken = readCookie('qanda_user_csrf');
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken);

  const body = JSON.stringify(data || {});
  const release = reserveKeepaliveBody(body);
  if (!release) return false;
  try {
    void fetch(apiUrl(url), {
    method: 'POST',
    headers,
    body,
    credentials: 'include',
    keepalive: true
    }).catch(() => undefined).finally(release);
    return true;
  } catch {
    release();
    return false;
  }
}

async function parseResponse<T>(res: Response): Promise<ApiResponse<T>> {
  const text = await res.text();
  if (!text) return { code: res.ok ? 0 : res.status, message: res.statusText || '请求失败', data: null as T };
  try {
    return JSON.parse(text) as ApiResponse<T>;
  } catch {
    return { code: res.ok ? 0 : res.status, message: text || '请求失败', data: text as T };
  }
}

export async function requestResponse(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const method = String(options.method || 'GET').toUpperCase();
  const hasBody = options.body !== undefined && options.body !== null;

  headers.set('X-Qanda-Client', 'user');
  if (hasBody && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (isUnsafeMethod(method)) {
    const csrfToken = readCookie('qanda_user_csrf');
    if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
  }

  const release = options.keepalive ? reserveKeepaliveBody(String(options.body || '')) : undefined;
  if (options.keepalive && !release) throw new Error('页面退出时的保存容量已满，请稍后重新提交');
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${url}`, { ...options, method, headers, credentials: 'include' });
  } finally {
    release?.();
  }
  return res;
}

export async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await requestResponse(url, options);
  const payload = await parseResponse<T>(res);
  if (!res.ok || payload.code !== 0) {
    if (payload.code === 'USER_LOGIN_DISABLED') handleUserLoginDisabled();
    throw new ApiError(payload.message || '请求失败', res.status, payload.code, payload);
  }
  return payload.data;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, data?: unknown) => request<T>(url, { method: 'POST', body: JSON.stringify(data || {}) }),
  put: <T>(url: string, data?: unknown) => request<T>(url, { method: 'PUT', body: JSON.stringify(data || {}) }),
  patch: <T>(url: string, data?: unknown) => request<T>(url, { method: 'PATCH', body: JSON.stringify(data || {}) }),
  delete: <T>(url: string) => request<T>(url, { method: 'DELETE' })
};
