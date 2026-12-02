import { createClient } from '@supabase/supabase-js';

const getSafeEnv = (key, fallback = '') => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.[key]) return import.meta.env[key];
    if (typeof process !== 'undefined' && process.env?.[key]) return process.env[key];
  } catch (e) {}
  return fallback;
};

const supabaseUrl = getSafeEnv('VITE_SUPABASE_URL', '');
const supabaseAnonKey = getSafeEnv('VITE_SUPABASE_ANON_KEY', '');

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-id')
);

export const supabaseConfig = {
  url: supabaseUrl || 'https://your-project-id.supabase.co',
  anonKey: supabaseAnonKey || 'your-public-anon-key',
  isConnected: isSupabaseConfigured
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
