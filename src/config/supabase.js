const getSafeEnv = (key, fallback) => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.[key]) return import.meta.env[key];
    if (typeof process !== 'undefined' && process.env?.[key]) return process.env[key];
  } catch (e) {}
  return fallback;
};

export const supabaseConfig = {
  url: getSafeEnv('VITE_SUPABASE_URL', 'https://your-project-id.supabase.co'),
  anonKey: getSafeEnv('VITE_SUPABASE_ANON_KEY', 'your-public-anon-key'),
  isConnected: false
};

// TODO: 接入真实 Supabase 时取消下方注释：
// import { createClient } from '@supabase/supabase-js';
// export const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey);
