# Progresso do Projeto

> Leia `AGENTS.md` e este arquivo antes de iniciar qualquer nova sessão.

## Status Geral das Etapas

| Etapa | Descrição | Status | Observações |
| :--- | :--- | :--- | :--- |
| **0** | Documentação inicial, verificação de limites/docs, riscos e `AGENTS.md` | **Concluída** | Limites verificados em 04/12/2026; `opencode.json` configurado. |
| **1** | Estrutura base (`frontend/`, `worker/`, `supabase/`, `docs/`) | **Concluída** | Workspaces npm, Vite, Vitest, ESLint, Wrangler, lockfile e 0 vulnerabilidades em produção. |
| **2** | Interface completa com dados de demonstração | **Concluída** | Todas as telas implementadas com modo Demonstração isolado e 10 testes passando. |
| **3** | Banco de dados, migrações SQL e testes de RLS | **Concluída** | 4 migrações versionadas (incluindo `004_hardening.sql`), RLS com `aal2` e testes de verificação (execução em Postgres real pendente do projeto Supabase). |
| **4** | Autenticação PKCE e MFA (TOTP / `aal2`) | **Concluída** | PKCE + HashRouter, sem cadastro público, bloqueio de acesso sem `aal2`, auditoria de login. |
| **5** | Movimentações, gráficos, categorias, orçamento, MEI e importação OFX/CSV | **Concluída** | Todas as funcionalidades testadas, inclusive trava de categoria manual e fallback de conta manual. |
| **6** | Backend no Cloudflare Workers | **Concluída** | Validação JWT/MFA (`aal2`), CORS estrito, rate limit, intervalo mínimo e logs minimizados. |
| **7** | Integração Meu Pluggy e sincronização sem duplicidade | **Concluída** | Endpoints `/auth`, `/items/{id}`, `/accounts`, `/v2/transactions` (cursor), normalização e reconciliação. |
| **8** | Revisão completa de Segurança e LGPD (`SEGURANCA.md`, `LGPD.md`, `INCIDENTES.md`) | **Concluída** | Documentação OWASP ASVS, ROPA LGPD e plano de resposta conforme Resolução CD/ANPD nº 15/2024. |
| **9** | Preparação de publicação e CI/CD (GitHub Actions) | **Concluída** | Opção A preparada (`ci-pages.yml`, Dependabot, `check-secrets.mjs`, `README.md`). Aguarda escolha antes de publicar. |
| **10** | Testes finais e validação completa | **Concluída** | Revisão de status na origem, importação idempotente, MEI sem teto fixo, falha parcial no Worker e CI de Pages reforçado. |

## Registro da Etapa 11 — Publicação no GitHub Pages (07/12/2026)
- Corrigido `.github/workflows/ci-pages.yml`: `VITE_BASE_PATH=/controlefinanceiro/` e deploy automático em `main` (removida a dependência de `ENABLE_GITHUB_PAGES`).
- Removido `.github/workflows/deploy.yml` (duplicado e com YAML inválido).
- Testes do frontend voltaram a rodar isolados do `.env` local (`vi.stubEnv` em `frontend/src/test/setup.js`), garantindo modo demonstração no CI.
- Adicionado fallback público de produção em `frontend/src/config/publicConfig.js` (apenas chave `anon`/publishable, segura para expor), usado quando as variáveis `VITE_*` não estão definidas no build do GitHub Actions.
- Verificado: `npm run lint`, `npm test` (15 frontend + 12 worker), `npm run build` com `VITE_BASE_PATH=/controlefinanceiro/` e `npm run check:secrets`.

## Registro da Etapa 12 — Unificação do deploy e diagnóstico (07/12/2026)
- Unificado o pipeline de CI/Pages em **um único** `.github/workflows/deploy.yml` (lint, testes, build e publicação) e removido o `ci-pages.yml` duplicado. Dois workflows publicando no mesmo ambiente do Pages disputavam e um sobrescrevia o outro.
- Configuração pública embutida (`frontend/src/config/publicConfig.js`) confirmada no bundle publicado: `supabaseUrl`, `supabaseAnonKey` (role `anon`) e `workerUrl` presentes em `https://victorhugowille.github.io/controlefinanceiro/`. Nenhuma variável do GitHub é obrigatória.
- Worker verificado: `GET /health` responde `{"ok":true}`; `OPTIONS /sync` e `POST /sync` retornam CORS apenas para `https://victorhugowille.github.io`; origem diferente recebe `403`; sem token recebe `401`.
- Banco verificado com a chave pública: `/auth/v1/health` e `/auth/v1/settings` respondem `200`; consultas anônimas a `transactions` e `profiles` retornam `[]`, comprovando que a RLS bloqueia acesso anônimo.
- Segredos do Worker verificados por nome (`wrangler secret list`): existem `ALLOWED_ORIGIN`, `ALLOWED_USER_ID`, `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `SUPABASE_ANON_KEY`, `SUPABASE_URL`; **falta `PLUGGY_ITEM_ID`** (necessário para sincronizar com o Pluggy).
- Projeto Supabase ainda com `disable_signup = false` (cadastro público ligado) — pendência manual no painel.
- Adicionado painel **Diagnóstico de conexão** em Configurações (modo, nível MFA, sessão, claim `aal` do token, contagem direta em `transactions`, contagens e erro técnico sem dados sensíveis) e botão "Recarregar dados agora". Mensagens de erro de sincronização passaram a exibir o `code` retornado pelo Worker.
- Verificado: `npm run lint` e `npm test` (15 frontend + 12 worker).
- Mensagens de erro de sincronização traduzem os códigos do Worker (`PLUGGY_NOT_CONFIGURED`, `PLUGGY_AUTH_FAILED`, `ITEM_NOT_FOUND`, `USER_AUTHORIZATION_EXPIRED`) em orientação acionável. Guia do `itemId` reconfirmado na documentação oficial da Pluggy em 07/12/2026.
- `PLUGGY_ITEM_ID` cadastrado no Worker em 07/12/2026 (item MeuPluggy, conector 200, `status = UPDATED`, consentimento até 07/12/2027). Valor não versionado; `wrangler secret list` confirma os 7 secrets obrigatórios.

## Registro da Etapa 13 — Ajustes de uso (07/12/2026)
- Menu lateral: removidos **MEI** e **Orçamento** (as rotas `/mei` e `/orcamento` continuam existindo para links diretos e testes).
- Página **Categorias** ganhou a seção **"Categorizar movimentações"**: lista as movimentações (padrão: somente sem categoria), busca por descrição e seletor de categoria por linha. A alteração usa `updateTransaction`, que marca `categoryLocked` e impede sobrescrita pelas regras automáticas.
- Formulário de nova categoria agora inicia como **Despesa** (antes Receita).
- Testes ajustados: navegação para MEI via hash e verificação de que MEI/Orçamento não aparecem mais no menu.
- Verificado: `npm run lint`, `npm test` (15 frontend + 12 worker), `npm run build` e `npm run check:secrets`.

## Registro da Etapa 14 — Login apenas com e-mail e senha (07/12/2026)
- **Banco:** criada `005_disable_mfa_requirement.sql`, que remove as 32 políticas `*_aal2` e cria `*_own` apenas com `auth.uid() = user_id`, além de recriar `upsert_synced_transactions` sem a checagem de `aal2`. `supabase/IDEMPOTENT_SETUP.sql` foi atualizado para o mesmo estado.
- **Worker:** `worker/src/auth.js` não exige mais `payload.aal === 'aal2'`; segue validando assinatura, emissor, audiência, expiração e `ALLOWED_USER_ID`.
- **Frontend:** removidas as rotas/páginas `/mfa-enroll` e `/mfa-verify`; `evaluateSessionSecurity` vai direto para `authenticated`, registra auditoria `login_password` e carrega os dados. Badge do topo mostra "Sessão ativa".
- **Diagnóstico:** removida a linha de níveis MFA e o aviso de bloqueio por `aal1`; o claim `aal` continua exibido apenas como informação.
- **Segurança:** decisão registrada em `docs/SEGURANCA.md` (risco residual de senha comprometida). Cadastro público deve continuar desativado e a senha deve ser longa e exclusiva.
- **Ação manual pendente:** executar a migração 005 no SQL Editor do Supabase e republicar o Worker. Sem isso, o login novo autentica mas a RLS antiga bloqueia os dados.
- Testes ajustados: Worker aceita `aal1` e continua bloqueando outro usuário; simulação RLS valida o estado da migração 005.
- Verificado: `npm run lint`, `npm test` (15 frontend + 13 worker), `npm run build` e `npm run check:secrets`.

## Registro da Etapa 10 — Revisão Final (04/12/2026)
- **Situação das transações:** `status` agora é carregado do banco e exibido em Movimentações. `removed_at_origin` fica visível para auditoria, mas é excluída de KPIs, gráficos, orçamento, MEI e contagem; `needs_review` exibe aviso com ação "Marcar revisada". Testes cobrem a exclusão.
- **Importação:** `importTransactionsBatch` e restauração de backup usam o RPC idempotente `upsert_synced_transactions`, que atualiza registros alterados, preserva categoria travada manualmente, reativa removidos e sinaliza duplicidades entre fontes ou por `external_id` alterado (renovação de `itemId`).
- **MEI:** removido o valor padrão fixo de 81000 do perfil. A página MEI exige configuração explícita do teto e a migração `004_hardening.sql` ajusta o default. Dados fictícios de demonstração continuam com valor de exemplo.
- **Worker:** sincronização passou a isolar falhas por conta e retornar `status: "partial"` + `failedAccounts`, continuando as demais contas. Teste novo cobre uma conta com erro e outra com sucesso.
- **UI/UX:** seletor de situação em Movimentações, aviso de consentimento expirado, seleção de conta manual sempre disponível na importação, sincronização da conta carregada e proteção contra duplo `enroll` de MFA no StrictMode.
- **CI:** adicionado `actions/configure-pages@v5` antes do artefato do GitHub Pages.
- **Verificado:** `npm run lint`, `npm test` (15 frontend + 12 worker), `npm run build`, `npm run check:secrets` e `npm audit --omit=dev --audit-level=high` (0 vulnerabilidades).

## Registro da Etapa 8 e Etapa 9 (04/12/2026)
- Criados `docs/SEGURANCA.md` (modelo de ameaças, checklist OWASP ASVS e limitações da CSP via meta tag no GitHub Pages), `docs/LGPD.md` (ROPA, minimização, transferência internacional e itens sujeitos a revisão jurídica) e `docs/INCIDENTES.md` (Resolução CD/ANPD nº 15/2024: 3 dias úteis / 6 dias úteis para pequeno porte, registro por 5 anos).
- Criados `.github/dependabot.yml`, `.github/workflows/ci-pages.yml` (Opção A preparada com permissões mínimas), `scripts/check-secrets.mjs` e `README.md` completo para iniciantes.
- Adicionado teste de restauração manual de backup JSON em `frontend/src/pages/Features.test.jsx`.
- Verificado: `npm run lint`, `npm test` (13 frontend + 10 worker), `npm run build`, `npm run check:secrets` e `npm audit --omit=dev --audit-level=high` (0 vulnerabilidades).

## Registro da Etapa 6 e Etapa 7 (04/12/2026)
- Implementados `worker/src/auth.js` (validação criptográfica JWT via JWKS ou HMAC, `exp`, `iss`, `aal === 'aal2'` e `ALLOWED_USER_ID`), `worker/src/security.js` (CORS restrito e rate limit), `worker/src/pluggy.js` (`/auth`, `/items/{id}`, `/accounts`, `/v2/transactions` com paginação por cursor `next` limitada para respeitar 50 subrequests), `worker/src/normalize.js` (inversão de sinal de cartão de crédito e mascaramento LGPD) e `worker/src/supabaseUserClient.js` (gravação com JWT do usuário mantendo RLS ativo, reconciliação de contas e detecção de removidas na origem).
- Criado `worker/test/worker.test.js` cobrindo CORS, JWT expirado/emissor inválido/`aal1`/outro usuário, rate limit, normalização de cartão e fluxo completo com paginação cursor v2 e logs sem dados sensíveis.
- Verificado: `npm run lint`, `npm --workspace=worker run test` (10 testes) e `npm run build`.

## Registro da Etapa 4 e Etapa 5 (04/12/2026)
- Autenticação PKCE com HashRouter validada: sem tela de cadastro público, verificação obrigatória de `aal2` (`MfaEnrollPage` / `MfaVerifyPage`), auditoria de `login_aal2` e política de privacidade acessível antes e depois do login.
- `supabaseData.js` ganhou `ensureManualAccount` para garantir importação OFX/CSV funcional mesmo sem conexão Meu Pluggy.
- `MeiPage.jsx` sincroniza o limite configurável ao carregar preferências e `vite.config.js` aplica `manualChunks` mantendo todos os chunks abaixo de 500 kB.
- Criado `frontend/src/pages/Features.test.jsx` testando trava manual de categoria (`categoryLocked`), orçamento, limite MEI configurável, importação CSV mascarada e bloqueio de cadastro público.
- Verificado: `npm run lint`, `npm test` (12 testes frontend + 5 testes worker) e `npm run build`.

## Registro da Etapa 3 (04/12/2026)
- Criadas migrações SQL versionadas em `supabase/migrations/`: `001_initial_schema.sql` (8 tabelas com `user_id` -> `auth.users`, índices, restrição única `(user_id, account_id, source, external_id)` e seed automático de categorias padrão), `002_rls_policies.sql` (RLS habilitado e forçado com `select/insert/update/delete` exigindo `auth.uid() = user_id` e `aal2`), `003_sync_rpc.sql` (upsert idempotente preservando `category_locked`) e, na Etapa 10, `004_hardening.sql` (default MEI sem valor fixo, índice de status e detecção de duplicidade por `external_id` alterado).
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
