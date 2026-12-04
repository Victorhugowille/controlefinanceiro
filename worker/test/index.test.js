import { describe, expect, it } from 'vitest';
import worker from '../src/index.js';

describe('Worker health', () => {
  it('responde ok em GET /health', async () => {
    const response = await worker.fetch(new Request('https://example.workers.dev/health'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ ok: true, service: 'meu-controle-financeiro-worker' });
  });
});
