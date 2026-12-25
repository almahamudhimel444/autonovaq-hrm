'use client';

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('hrm_token');
}

export function getUser() {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem('hrm_user') || 'null'); } catch { return null; }
}

export function setSession(token, user) {
  localStorage.setItem('hrm_token', token);
  localStorage.setItem('hrm_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('hrm_token');
  localStorage.removeItem('hrm_user');
}

export async function api(path, opts = {}) {
  const token = getToken();
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${BASE}/api/v1${path}`, { method: opts.method || 'GET', headers, body, cache: 'no-store' });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function apiBase() {
  return BASE;
}
