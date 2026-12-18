const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
  console.warn('WARNING: SUPABASE_URL and SUPABASE_ANON_KEY must be defined in the environment.');
}

// Global Supabase client (using service role key if available for backend operations).
// DO NOT use this for normal user CRUD. Use createUserClient(accessToken) instead.
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY && !env.SUPABASE_SERVICE_ROLE_KEY.includes('mock') 
  ? env.SUPABASE_SERVICE_ROLE_KEY 
  : env.SUPABASE_ANON_KEY;

const supabase = createClient(
  env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  serviceRoleKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  }
);

module.exports = { supabase };
