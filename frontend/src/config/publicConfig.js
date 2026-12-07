// Configuracao publica do frontend (chaves publicas, seguras para expor).
// Usada como fallback quando as variaveis VITE_* nao estao definidas no build.
export const PUBLIC_CONFIG = {
  supabaseUrl: 'https://rwukrrvziluzyjertokv.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3dWtycnZ6aWx1enlqZXJ0b2t2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDE0NjMsImV4cCI6MjExMTk3NzQ2M30.M0v64RdPnqc-Y-jit2SNR-30W783bSszF4_eV3TTLsM',
  workerUrl: 'https://meu-controle-financeiro-worker.meu-controle-financeiro-pj.workers.dev',
};
