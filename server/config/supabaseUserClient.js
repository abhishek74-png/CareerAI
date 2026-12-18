const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

function decodeJwtPayload(token) {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length >= 2) {
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');
      return JSON.parse(jsonPayload);
    }
  } catch (e) {}
  return null;
}

/**
 * Creates a user-scoped Supabase client that enforces Row Level Security (RLS)
 * by attaching the authenticated user's access token to all requests.
 * Falls back to the server's database client if token is expired.
 *
 * @param {string} accessToken - The Bearer token from the authorization header
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
const createUserClient = (accessToken) => {
  if (!accessToken) {
    const { supabase } = require('./supabase');
    return supabase;
  }

  // Check if token has expired
  const decoded = decodeJwtPayload(accessToken);
  if (decoded && decoded.exp && (decoded.exp * 1000 < Date.now())) {
    const { supabase } = require('./supabase');
    return supabase;
  }

  return createClient(
    env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );
};

module.exports = { createUserClient };
