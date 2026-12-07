import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Testes rodam sempre em modo demonstração, sem depender do .env local.
vi.stubEnv('VITE_SUPABASE_URL', '');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
vi.stubEnv('VITE_WORKER_URL', '');

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
