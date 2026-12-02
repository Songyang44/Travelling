import { createClient } from '@supabase/supabase-js';

// 静态读取环境变量（同时兼容 Vercel 上的 SUPABASE_* 与本地 VITE_SUPABASE_*）
const supabaseUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.SUPABASE_URL ||
  ''
).trim();

const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.SUPABASE_ANON_KEY ||
  ''
).trim();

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
