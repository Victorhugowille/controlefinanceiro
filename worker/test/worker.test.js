import { SignJWT } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyAuthorizedUserJwt } from '../src/auth.js';
import { createWorkerHandler } from '../src/index.js';
import { normalizePluggyTransaction } from '../src/normalize.js';
import { resetRateLimitsForTest } from '../src/security.js';

const SECRET = 'super-secret-test-key-32-chars-min!!';
const ALLOWED_USER = '11111111-1111-1111-1111-111111111111';
const OTHER_USER = '22222222-2222-2222-2222-222222222222';
const SUPABASE_URL = 'https://projeto.supabase.co';

const BASE_ENV = {
  SUPABASE_URL,
  SUPABASE_ANON_KEY: 'anon-key-publica',
  SUPABASE_JWT_SECRET: SECRET,
  ALLOWED_USER_ID: ALLOWED_USER,
  ALLOWED_ORIGIN: 'https://usuario.github.io',
  PLUGGY_CLIENT_ID: 'pluggy-cid',
  PLUGGY_CLIENT_SECRET: 'pluggy-csec',
  PLUGGY_ITEM_ID: 'item-1',
  MIN_SYNC_INTERVAL_SECONDS: '300',
  RATE_LIMIT_MAX_REQUESTS: '30',
  RATE_LIMIT_WINDOW_SECONDS: '60',
};

async function mintJwt({
  sub = ALLOWED_USER,
  aal = 'aal1',
  iss = `${SUPABASE_URL}/auth/v1`,
  expiresIn = '10m',
} = {}) {
  return new SignJWT({ aal, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(iss)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(SECRET));
}

describe('Worker Segurança e Autorização', () => {
  beforeEach(() => {
    resetRateLimitsForTest();
  });

  it('bloqueia origem não autorizada por CORS', async () => {
    const worker = createWorkerHandler();
    const res = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: { Origin: 'https://malicioso.example' },
      }),
      BASE_ENV
    );
    expect(res.status).toBe(403);
  });

  it('exige JWT válido e usuário autorizado (MFA não é mais exigido)', async () => {
    const worker = createWorkerHandler();

    // Sem token -> 401
    const noAuth = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: { Origin: 'https://usuario.github.io' },
      }),
      BASE_ENV
    );
    expect(noAuth.status).toBe(401);

    // Token expirado -> 401
    const expiredToken = await mintJwt({ expiresIn: '-10s' });
    const expiredRes = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: {
          Origin: 'https://usuario.github.io',
          Authorization: `Bearer ${expiredToken}`,
        },
      }),
      BASE_ENV
    );
    expect(expiredRes.status).toBe(401);

    // Emissor inválido -> 401
    const wrongIssToken = await mintJwt({ iss: 'https://outro.supabase.co/auth/v1' });
    const wrongIssRes = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: {
          Origin: 'https://usuario.github.io',
          Authorization: `Bearer ${wrongIssToken}`,
        },
      }),
      BASE_ENV
    );
    expect(wrongIssRes.status).toBe(401);

    // aal1 (sem MFA) é aceito: a segunda etapa não é mais exigida
    const aal1Token = await mintJwt({ aal: 'aal1' });
    const aal1Auth = await verifyAuthorizedUserJwt(
      new Request('https://worker.example/sync', {
        headers: { Authorization: `Bearer ${aal1Token}` },
      }),
      BASE_ENV
    );
    expect(aal1Auth.ok).toBe(true);

    // Outro usuário mesmo com aal2 -> 403
    const otherToken = await mintJwt({ sub: OTHER_USER, aal: 'aal2' });
    const otherRes = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: {
          Origin: 'https://usuario.github.io',
          Authorization: `Bearer ${otherToken}`,
        },
      }),
      BASE_ENV
    );
    expect(otherRes.status).toBe(403);
  });

  it('aplica rate limit quando excede o limite de requisições', async () => {
    const worker = createWorkerHandler();
    const envTight = { ...BASE_ENV, RATE_LIMIT_MAX_REQUESTS: '2' };

    for (let i = 0; i < 2; i += 1) {
      const res = await worker.fetch(
        new Request('https://worker.example/sync', {
          method: 'POST',
          headers: { Origin: 'https://usuario.github.io', 'CF-Connecting-IP': '198.51.100.1' },
        }),
        envTight
      );
      expect(res.status).toBe(401);
    }

    const blocked = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: { Origin: 'https://usuario.github.io', 'CF-Connecting-IP': '198.51.100.1' },
      }),
      envTight
    );
    expect(blocked.status).toBe(429);
  });
});

describe('Normalização e Sincronização Meu Pluggy', () => {
  beforeEach(() => {
    resetRateLimitsForTest();
  });

  it('normaliza sinais de conta BANK vs CREDIT e mascara CPF/CNPJ/Pix', () => {
    const bankIncome = normalizePluggyTransaction(
      {
        id: 't1',
        date: '2026-12-02T10:00:00Z',
        amount: 2500,
        description: 'PIX RECEBIDO 123.456.789-00',
      },
      { dbId: 'acc-uuid', accountType: 'BANK' }
    );
    expect(bankIncome.amount).toBe(2500);
    expect(bankIncome.type).toBe('income');
    expect(bankIncome.description).not.toContain('123.456.789-00');

    const creditPurchase = normalizePluggyTransaction(
      {
        id: 't2',
        date: '2026-12-02T10:00:00Z',
        amount: 199.9,
        description: 'LOJA EXEMPLO',
      },
      { dbId: 'card-uuid', accountType: 'CREDIT' }
    );
    expect(creditPurchase.amount).toBe(-199.9);
    expect(creditPurchase.type).toBe('expense');
  });

  it('executa fluxo completo com paginação cursor v2, reconciliação e logs sem dados sensíveis', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const rpcPayloads = [];
    let accountPatched = false;

    const mockFetch = vi.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/rest/v1/sync_history?select=last_sync,status,consent_expires_at&order=last_sync.desc&limit=1')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/auth') {
        return new Response(JSON.stringify({ apiKey: 'pluggy-api-key' }), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/items/item-1') {
        return new Response(
          JSON.stringify({
            id: 'item-1',
            status: 'UPDATED',
            consentExpiresAt: '2027-12-01T00:00:00Z',
          }),
          { status: 200 }
        );
      }
      if (target === 'https://api.pluggy.ai/accounts?itemId=item-1') {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'pluggy-acc-new-id',
                name: 'Sicredi PJ',
                type: 'BANK',
                bankData: { institutionName: 'Sicredi' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (target.includes('/rest/v1/accounts?select=')) {
        // Simula conta existente cujo external_id mudou após renovação do itemId
        return new Response(
          JSON.stringify([
            {
              id: 'db-acc-1',
              external_id: 'pluggy-acc-old-id',
              name: 'Sicredi PJ',
              institution: 'Sicredi',
              source: 'pluggy',
            },
          ]),
          { status: 200 }
        );
      }
      if (target.includes('/rest/v1/accounts?id=eq.db-acc-1') && init.method === 'PATCH') {
        accountPatched = true;
        return new Response(null, { status: 204 });
      }
      if (target.includes('/rest/v1/categories?')) {
        return new Response(JSON.stringify([{ id: 'cat-outros', name: 'Outros', type: 'expense' }]), {
          status: 200,
        });
      }
      if (target.includes('/rest/v1/category_rules?')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/v2/transactions?accountId=pluggy-acc-new-id') {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'tx-p1',
                date: '2026-12-01T12:00:00Z',
                amount: 4200,
                description: 'PIX RECEBIDO CNPJ 12.345.678/0001-99',
              },
            ],
            next: '?accountId=pluggy-acc-new-id&after=cursor2',
          }),
          { status: 200 }
        );
      }
      if (target === 'https://api.pluggy.ai/v2/transactions?accountId=pluggy-acc-new-id&after=cursor2') {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'tx-p2',
                date: '2026-12-02T12:00:00Z',
                amount: -150,
                description: 'TARIFA BANCARIA',
              },
            ],
            next: null,
          }),
          { status: 200 }
        );
      }
      if (target.endsWith('/rest/v1/rpc/upsert_synced_transactions')) {
        const body = JSON.parse(init.body);
        rpcPayloads.push(...body.rows_json);
        return new Response(JSON.stringify(body.rows_json.length), { status: 200 });
      }
      if (target.includes('/rest/v1/transactions?select=id,external_id,status')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/sync_history') || target.endsWith('/rest/v1/audit_log')) {
        return new Response('', { status: 201 });
      }
      return new Response('{}', { status: 200 });
    });

    const worker = createWorkerHandler({ fetch: mockFetch });
    const token = await mintJwt();

    const res = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: {
          Origin: 'https://usuario.github.io',
          Authorization: `Bearer ${token}`,
        },
      }),
      BASE_ENV
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.imported).toBe(2);
    expect(body.consentExpiresAt).toBe('2027-12-01T00:00:00Z');
    expect(accountPatched).toBe(true);
    expect(rpcPayloads).toHaveLength(2);
    expect(rpcPayloads[0].description).not.toContain('12.345.678/0001-99');

    // Garante que o log não contém token, descrição ou valor
    const loggedText = infoSpy.mock.calls.flat().join(' ');
    expect(loggedText).not.toContain(token);
    expect(loggedText).not.toContain('TARIFA BANCARIA');
    expect(loggedText).not.toContain('4200');
    infoSpy.mockRestore();
  });

  it('retorna status partial quando uma conta falha e continua processando as demais', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rpcPayloads = [];

    const mockFetch = vi.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/rest/v1/sync_history?select=')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/auth') {
        return new Response(JSON.stringify({ apiKey: 'pluggy-api-key' }), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/items/item-1') {
        return new Response(
          JSON.stringify({ id: 'item-1', status: 'UPDATED', consentExpiresAt: null }),
          { status: 200 }
        );
      }
      if (target === 'https://api.pluggy.ai/accounts?itemId=item-1') {
        return new Response(
          JSON.stringify({
            results: [
              { id: 'pluggy-acc-ok', name: 'Sicredi OK', type: 'BANK' },
              { id: 'pluggy-acc-fail', name: 'Sicredi Falha', type: 'BANK' },
            ],
          }),
          { status: 200 }
        );
      }
      if (target.includes('/rest/v1/accounts?select=')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target.includes('/rest/v1/accounts?on_conflict=') && init.method === 'POST') {
        const body = JSON.parse(init.body);
        const externalId = body[0].external_id;
        return new Response(JSON.stringify([{ id: `db-${externalId}` }]), { status: 201 });
      }
      if (target.includes('/rest/v1/categories?')) {
        return new Response(JSON.stringify([{ id: 'cat-outros', name: 'Outros', type: 'expense' }]), {
          status: 200,
        });
      }
      if (target.includes('/rest/v1/category_rules?')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target === 'https://api.pluggy.ai/v2/transactions?accountId=pluggy-acc-ok') {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'tx-ok',
                date: '2026-12-01T12:00:00Z',
                amount: 100,
                description: 'ENTRADA OK',
              },
            ],
            next: null,
          }),
          { status: 200 }
        );
      }
      if (target === 'https://api.pluggy.ai/v2/transactions?accountId=pluggy-acc-fail') {
        return new Response(JSON.stringify({ message: 'falha temporária' }), { status: 500 });
      }
      if (target.endsWith('/rest/v1/rpc/upsert_synced_transactions')) {
        const body = JSON.parse(init.body);
        rpcPayloads.push(...body.rows_json);
        return new Response(JSON.stringify(body.rows_json.length), { status: 200 });
      }
      if (target.includes('/rest/v1/transactions?select=id,external_id,status')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/sync_history') || target.endsWith('/rest/v1/audit_log')) {
        return new Response('', { status: 201 });
      }
      return new Response('{}', { status: 200 });
    });

    const worker = createWorkerHandler({ fetch: mockFetch });
    const token = await mintJwt();

    const res = await worker.fetch(
      new Request('https://worker.example/sync', {
        method: 'POST',
        headers: {
          Origin: 'https://usuario.github.io',
          Authorization: `Bearer ${token}`,
        },
      }),
      BASE_ENV
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('partial');
    expect(body.failedAccounts).toBe(1);
    expect(body.imported).toBe(1);
    expect(rpcPayloads).toHaveLength(1);
    errorSpy.mockRestore();
  });
});
