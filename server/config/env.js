const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

const aiProvider = (process.env.AI_PROVIDER || '').trim();
const aiApiKey = (process.env.AI_API_KEY || '').trim();
const isMockOrMissingAI =
  !aiProvider ||
  aiProvider.toLowerCase() === 'mock' ||
  !aiApiKey ||
  aiApiKey === 'mock_key' ||
  aiApiKey === 'your_ai_api_key_here';

module.exports = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  SUPABASE_URL: process.env.SUPABASE_URL || 'https://your-supabase-url.supabase.co',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  // Set AI_PROVIDER (e.g. 'openai', 'gemini', 'groq', 'openrouter', 'deepseek') and a valid AI_API_KEY
  AI_PROVIDER: aiProvider,
  AI_API_KEY: aiApiKey,
  AI_BASE_URL: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
  AI_MODEL: (process.env.AI_MODEL || 'gpt-4o-mini').trim(),
  AI_DEMO_MODE: process.env.AI_DEMO_MODE === 'true' || isMockOrMissingAI,
  JWT_SECRET: process.env.JWT_SECRET || 'career-ai-super-secret-jwt-key-2026',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  // Optional Job Aggregation Provider Credentials (Backend Only)
  ADZUNA_APP_ID: (process.env.ADZUNA_APP_ID || '').trim(),
  ADZUNA_APP_KEY: (process.env.ADZUNA_APP_KEY || '').trim(),
  ADZUNA_COUNTRY: (process.env.ADZUNA_COUNTRY || 'in').trim().toLowerCase(),
  JSEARCH_API_KEY: (process.env.JSEARCH_API_KEY || '').trim(),
  THEMUSE_API_KEY: (process.env.THEMUSE_API_KEY || '').trim(),
  JOB_SYNC_CACHE_TTL_MINUTES: Math.max(1, Number(process.env.JOB_SYNC_CACHE_TTL_MINUTES) || 15)
};
