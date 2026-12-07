import { createClient } from '@supabase/supabase-js';
import { PUBLIC_CONFIG } from '../config/publicConfig.js';

// Fallback de produção: usa a configuração pública embutida quando as
// variáveis VITE_* não estiverem definidas no ambiente de build.
const fallback = import.meta.env.PROD ? PUBLIC_CONFIG : {};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || fallback.supabaseUrl || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || fallback.supabaseAnonKey || '';
export const WORKER_URL = import.meta.env.VITE_WORKER_URL || fallback.workerUrl || '';
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || 'privacidade@exemplo.com';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('seu-projeto.supabase.co') &&
  !supabaseAnonKey.includes('sua-chave-publica');

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        autoRefreshToken: true,
        persistSession: true,
      },
    })
  : null;

export function isSupabasePausedError(error) {
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('503') ||
    msg.includes('project is paused') ||
    msg.includes('pausado')
  );
}
