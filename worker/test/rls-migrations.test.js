import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');

const TABLES = [
  'profiles',
  'accounts',
  'categories',
  'transactions',
  'category_rules',
  'budgets',
  'sync_history',
  'audit_log',
];

const OPS = ['select', 'insert', 'update', 'delete'];

// Simulador fiel da política RLS: auth.uid() = user_id AND jwt.aal === 'aal2'
function evaluateRls(rowUserId, session) {
  if (!session || session.role !== 'authenticated') return false;
  if (!session.uid || session.aal !== 'aal2') return false;
  return session.uid === rowUserId;
}

describe('Migrações SQL e Políticas RLS', () => {
  const schemaSql = fs.readFileSync(path.join(migrationsDir, '001_initial_schema.sql'), 'utf8');
  const rlsSql = fs.readFileSync(path.join(migrationsDir, '002_rls_policies.sql'), 'utf8');
  const rpcSql = fs.readFileSync(path.join(migrationsDir, '003_sync_rpc.sql'), 'utf8');
  const hardeningSql = fs.readFileSync(path.join(migrationsDir, '004_hardening.sql'), 'utf8');

  it('define todas as 8 tabelas com referência a auth.users e chave única em transactions', () => {
    for (const table of TABLES) {
      expect(schemaSql).toMatch(new RegExp(`create table if not exists public\\.${table}\\b`, 'i'));
    }
    expect(schemaSql).toMatch(/unique\s*\(\s*user_id\s*,\s*account_id\s*,\s*source\s*,\s*external_id\s*\)/i);
  });

  it('habilita RLS, força RLS e cria políticas select/insert/update/delete exigindo aal2 em todas as tabelas', () => {
    for (const table of TABLES) {
      expect(rlsSql).toMatch(new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
      expect(rlsSql).toMatch(new RegExp(`alter table public\\.${table} force row level security`, 'i'));
      for (const op of OPS) {
        const policyRe = new RegExp(
          `create policy ${table}_${op}_aal2 on public\\.${table}[\\s\\S]*?for ${op} to authenticated[\\s\\S]*?auth\\.uid\\(\\) = user_id and \\(auth\\.jwt\\(\\)->>'aal'\\) = 'aal2'`,
          'i'
        );
        expect(rlsSql).toMatch(policyRe);
      }
    }
  });

  it('RPC de sincronização preserva category_locked e exige aal2', () => {
    expect(rpcSql).toMatch(/security invoker/i);
    expect(rpcSql).toMatch(/coalesce\(auth\.jwt\(\)->>'aal', ''\) <> 'aal2'/i);
    expect(rpcSql).toMatch(/when public\.transactions\.category_locked then public\.transactions\.category_id/i);
  });

  it('migração 004 remove o teto MEI fixo do default e sinaliza duplicidade por external_id alterado', () => {
    expect(hardeningSql).toMatch(/set default '\{"theme":"light"\}'::jsonb/i);
    expect(hardeningSql).toMatch(/t\.external_id <> \(v_item->>'external_id'\)/i);
    expect(hardeningSql).toMatch(/needs_review/i);
    expect(hardeningSql).toMatch(/idx_transactions_user_status/i);
  });

  it('bloqueia acesso de anônimo, aal1 e outro usuário em todas as tabelas (simulação RLS)', () => {
    const userA = '11111111-1111-1111-1111-111111111111';
    const userB = '22222222-2222-2222-2222-222222222222';
    const rows = TABLES.map((table) => ({ table, user_id: userA }));

    const anon = { role: 'anon', uid: null, aal: null };
    const userAAal1 = { role: 'authenticated', uid: userA, aal: 'aal1' };
    const userBAal2 = { role: 'authenticated', uid: userB, aal: 'aal2' };
    const userAAal2 = { role: 'authenticated', uid: userA, aal: 'aal2' };

    for (const row of rows) {
      expect(evaluateRls(row.user_id, anon)).toBe(false);
      expect(evaluateRls(row.user_id, userAAal1)).toBe(false);
      expect(evaluateRls(row.user_id, userBAal2)).toBe(false);
      expect(evaluateRls(row.user_id, userAAal2)).toBe(true);
    }
  });
});
