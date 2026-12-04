# Progresso do Projeto

> Leia `AGENTS.md` e este arquivo antes de iniciar qualquer nova sessão.

## Status Geral das Etapas

| Etapa | Descrição | Status | Observações |
| :--- | :--- | :--- | :--- |
| **0** | Documentação inicial, verificação de limites/docs, riscos e `AGENTS.md` | **Concluída** | Limites verificados em 04/12/2026; `opencode.json` configurado. |
| **1** | Estrutura base (`frontend/`, `worker/`, `supabase/`, `docs/`) | **Concluída** | Workspaces npm, Vite, Vitest, ESLint, Wrangler, lockfile e 0 vulnerabilidades em produção. |
| **2** | Interface completa com dados de demonstração | **Concluída** | Todas as telas implementadas com modo Demonstração isolado e 10 testes passando. |
| **3** | Banco de dados, migrações SQL e testes de RLS | Em andamento | Em execução. |
| **4** | Autenticação PKCE e MFA (TOTP / `aal2`) | Pendente | — |
| **5** | Movimentações, gráficos, categorias, orçamento, MEI e importação OFX/CSV | Pendente | — |
| **6** | Backend no Cloudflare Workers | Pendente | — |
| **7** | Integração Meu Pluggy e sincronização sem duplicidade | Pendente | — |
| **8** | Revisão completa de Segurança e LGPD (`SEGURANCA.md`, `LGPD.md`, `INCIDENTES.md`) | Pendente | — |
| **9** | Preparação de publicação e CI/CD (GitHub Actions) | Pendente | Perguntar Opção A vs Opção B antes de publicar. |
| **10** | Testes finais e validação completa | Pendente | — |

## Registro da Etapa 3 (04/12/2026)
- Criadas migrações SQL versionadas em `supabase/migrations/`: `001_initial_schema.sql` (8 tabelas com `user_id` -> `auth.users`, índices, restrição única `(user_id, account_id, source, external_id)` e seed automático de categorias padrão), `002_rls_policies.sql` (RLS habilitado e forçado com `select/insert/update/delete` exigindo `auth.uid() = user_id` e `aal2`) e `003_sync_rpc.sql` (upsert idempotente preservando `category_locked`).
- Criados `supabase/tests/rls_verification.sql` e `worker/test/rls-migrations.test.js` (validação estrutural das políticas e simulação de acesso anon/aal1/outro usuário/aal2).
- Verificado: `npm run lint`, `npm test` (9 frontend + 5 worker) e `npm run build`. Execução direta em PostgreSQL real pendente (Docker daemon indisponível localmente; rodar `rls_verification.sql` no SQL Editor do Supabase ao criar o projeto).

## Registro da Etapa 2 (04/12/2026)
- Criado design system verde minimalista (`tokens.css`, `global.css`) com temas claro/escuro, `tabular-nums`, acessibilidade (`skip-link`, `:focus-visible`, rótulos) e `prefers-reduced-motion`.
- Implementados módulos puros: `formatters.js` (BRL, `America/Sao_Paulo`), `lgpd.js` (mascaramento CPF/CNPJ/Pix e proteção CSV contra formula injection), `finance.js` (KPIs, comparativo mensal, séries, rosca, orçamento, MEI configurável e exclusão de transferências internas) e `importers.js` (OFX + CSV + deduplicação).
- Implementadas todas as telas no `AppShell` com `HashRouter` e modo Demonstração estritamente isolado (`DashboardPage`, `MovimentacoesPage`, `CategoriasPage`, `OrcamentoPage`, `MeiPage`, `ImportarPage`, `ConfiguracoesPage`, `PrivacidadePage`, `AuthPages`).
- Verificado: `npm run lint` (0 erros), `npm test` (9 testes frontend + 1 teste worker) e `npm run build`.

## Registro da Etapa 1 (04/12/2026)
- Criados `package.json` (npm workspaces), `frontend/` (Vite + React + HashRouter + Recharts + Lucide + Supabase JS + Vitest + ESLint), `worker/` (Cloudflare Worker + `jose` + Wrangler + Vitest + ESLint) e `supabase/config.toml`.
- Configurados `.env.example` (frontend), `.dev.vars.example` (worker) e CSP inicial via `<meta>` no `frontend/index.html`.
- Verificado: `npm run lint` (frontend e worker), `npm test` (2/2 testes), `npm run build` e `npm audit --omit=dev` (0 vulnerabilidades em produção).

## Registro da Etapa 0 (04/12/2026)
- Repositório Git inicializado na branch `main`.
- Verificados limites atuais (04/12/2026) de Supabase Free, Cloudflare Workers Free, GitHub Pages Free, Meu Pluggy e Resolução CD/ANPD nº 15/2024.
- Criados: `AGENTS.md`, `opencode.json`, `.gitignore`, `docs/CUSTOS.md`, `docs/DECISOES.md`, `docs/RISCOS.md`, `docs/PENDENCIAS_MANUAIS.md`, `docs/PROGRESSO.md`.
- Nota de verificação: ainda não há código JS ou suite de testes nesta etapa (`lint`, `test` e `build` serão configurados na Etapa 1).
