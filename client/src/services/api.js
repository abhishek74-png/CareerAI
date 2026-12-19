import axios from 'axios';
import { supabase } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Single-flight lock so concurrent Promise.all requests never race Supabase refresh token rotation
let refreshInFlight = null;

function isTokenFresh(token, bufferMs = 15000) {
  if (!token || typeof token !== 'string') return false;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (!payload?.exp) return true;
    return payload.exp * 1000 > Date.now() + bufferMs;
  } catch {
    return false;
  }
}

async function refreshSupabaseSessionOnce() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data?.session?.access_token) {
          localStorage.setItem('career_ai_token', data.session.access_token);
          return data.session;
        }
        return null;
      } catch (e) {
        console.warn('Session auto-refresh notice:', e?.message || e);
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function getValidAccessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    let session = data?.session;

    if (session) {
      const expiresAtMs = session.expires_at ? session.expires_at * 1000 : null;
      if ((expiresAtMs && expiresAtMs < Date.now() + 60000) || !isTokenFresh(session.access_token, 60000)) {
        const refreshed = await refreshSupabaseSessionOnce();
        if (refreshed) session = refreshed;
      }

      if (session?.access_token && isTokenFresh(session.access_token, 5000)) {
        localStorage.setItem('career_ai_token', session.access_token);
        return session.access_token;
      }
    }
  } catch {}

  const cached = localStorage.getItem('career_ai_token');
  if (isTokenFresh(cached, 5000)) {
    return cached;
  }

  localStorage.removeItem('career_ai_token');
  return null;
}

// Intercept requests to attach a fresh Supabase JWT Bearer token
api.interceptors.request.use(
  async (config) => {
    const token = await getValidAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (config.headers?.Authorization) {
      delete config.headers.Authorization;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Intercept responses for single-flight refresh retry on 401 and clean sign-out when unrecoverable
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshedSession = await refreshSupabaseSessionOnce();
      if (refreshedSession?.access_token) {
        originalRequest.headers.Authorization = `Bearer ${refreshedSession.access_token}`;
        return api(originalRequest);
      }

      // Session could not be refreshed -> clear stale auth state so user is prompted cleanly to sign in
      localStorage.removeItem('career_ai_token');
      localStorage.removeItem('career_ai_active_user');
      await supabase.auth.signOut().catch(() => {});
    }

    const message = error.response?.data?.message || 'An unexpected error occurred.';
    console.error('API Error:', message);
    return Promise.reject(error);
  }
);

export default api;
