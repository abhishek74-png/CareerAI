import axios from 'axios';
import { supabase } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Intercept requests to attach fresh JWT token and user identity
api.interceptors.request.use(
  async (config) => {
    let token = null;
    let userId = null;

    try {
      // 1. Prioritize active Supabase auth session
      const { data } = await supabase.auth.getSession();
      let session = data?.session;

      // Automatically refresh if token is expired or expiring within 60 seconds
      if (session && session.expires_at && (session.expires_at * 1000 < Date.now() + 60000)) {
        try {
          const { data: refreshData } = await supabase.auth.refreshSession();
          if (refreshData?.session) {
            session = refreshData.session;
          }
        } catch (e) {
          console.warn('Session auto-refresh notice:', e);
        }
      }

      if (session?.access_token) {
        token = session.access_token;
        userId = session.user?.id;
        localStorage.setItem('career_ai_token', token);
      }
    } catch (e) {}

    // 2. Fallback to cached token if session wasn't returned
    if (!token) {
      token = localStorage.getItem('career_ai_token');
    }

    if (!userId) {
      try {
        const cachedUser = JSON.parse(localStorage.getItem('career_ai_active_user') || '{}');
        userId = cachedUser.user_id || cachedUser.id;
      } catch (e) {}
    }

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }


    return config;
  },
  (error) => Promise.reject(error)
);

// Intercept responses for global error handling and auto-retry on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If 401 Unauthorized, attempt a session refresh and retry once
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError && data?.session?.access_token) {
          const freshToken = data.session.access_token;
          localStorage.setItem('career_ai_token', freshToken);
          originalRequest.headers.Authorization = `Bearer ${freshToken}`;
          return api(originalRequest);
        }
      } catch (refreshErr) {
        console.warn('Auto token retry failed:', refreshErr);
      }
    }

    const message = error.response?.data?.message || 'An unexpected error occurred.';
    console.error('API Error:', message);
    return Promise.reject(error);
  }
);

export default api;
