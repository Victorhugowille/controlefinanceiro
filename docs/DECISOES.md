# Registro de Decisões Técnicas (ADRs)

Decisões reversíveis tomadas de forma autônoma durante o desenvolvimento, com contexto e justificativa.

## ADR-001: Stack Frontend 100% JavaScript com Vite + HashRouter
- **Data:** 04/12/2026
- **Decisão:** Utilizar React 18/19 com Vite em JavaScript puro (`.js` e `.jsx`), CSS moderno com variáveis CSS (Design Tokens) e `HashRouter` (`react-router-dom`).
- **Motivo:** Requisito obrigatório sem TypeScript e sem Next.js. `HashRouter` elimina erro 404 ao recarregar páginas no GitHub Pages (onde não há rewrite server-side). CSS moderno com tokens garante temas claro/escuro, `prefers-reduced-motion` e zero dependências de frameworks pagos.

## ADR-002: Autenticação PKCE com MFA Obrigatório (`aal2`)
- **Data:** 04/12/2026
- **Decisão:** Configurar `@supabase/supabase-js` com `flowType: 'pkce'` e verificação explícita de `getAuthenticatorAssuranceLevel()` exigindo `currentLevel === 'aal2'` nas rotas protegidas e nas políticas RLS.
- **Motivo:** Garante que mesmo após login com senha, nenhuma tabela do banco possa ser lida ou escrita sem conclusão do segundo fator TOTP.

## ADR-003: Paginação por Cursor na API v2 do Pluggy (`/v2/transactions`)
- **Data:** 04/12/2026
- **Decisão:** Utilizar `GET /v2/transactions` com paginação baseada em cursor (`next`), substituindo o legado `GET /transactions` (`page` / `pageSize`), e respeitar o limite de subrequests do Cloudflare Workers Free (50 subrequests/invocação) processando em lotes se necessário.
- **Motivo:** Conforme documentação atual do Pluggy (verificada em 04/12/2026), `GET /transactions` está depreciado e `/v2/transactions` é o padrão atual, mais estável contra deslocamento de registros.

## ADR-004: Normalização de Sinais (Banco vs Cartão de Crédito) e Transferências Internas
- **Data:** 04/12/2026
- **Decisão:** Armazenar valores normalizados no painel onde entradas têm sinal positivo (`type = 'credit'`) e saídas têm sinal negativo ou são tratadas por `type = 'debit'` com `amount numeric(14,2)` positivo ou com convenção explícita; padronizaremos `amount` armazenado com sinal real do fluxo de caixa (`> 0` receita/entrada, `< 0` despesa/saída) e `type` (`'income' | 'expense' | 'transfer'`), invertendo o sinal de transações de cartão de crédito vindas do Pluggy (onde compras vêm positivas e pagamento de fatura vem negativo). Transferências internas (`scope = 'transferencia'`) não entram nos totais de receita, despesa ou faturamento MEI.
- **Motivo:** Evita ambiguidade em somatórios, gráficos mensais e cálculo de faturamento anual MEI, mantendo consistência entre importação OFX/CSV, demonstração e API Pluggy.

## ADR-005: Parsers OFX e CSV Nativos em JavaScript Puro
- **Data:** 04/12/2026
- **Decisão:** Implementar parsers OFX (suporte a SGML OFX v1 e XML OFX v2) e CSV (detecção de separador `,` ou `;`, formatos de data `DD/MM/AAAA` e `AAAA-MM-DD`, valores BR `1.234,56` e US `1234.56`) em módulos JS puros compartilháveis e testáveis via Vitest.
- **Motivo:** Zero dependências externas potencialmente vulneráveis, controle total contra formula injection, validação estrita de tamanho e fácil deduplicação via `FITID` (OFX) ou hash determinístico (CSV).

## ADR-006: Menor Privilégio no Cloudflare Worker
- **Data:** 04/12/2026
- **Decisão:** O Worker recebe o JWT do usuário no cabeçalho `Authorization: Bearer <token>`, valida assinatura (via JWKS do Supabase ou segredo JWT configurado), expiração (`exp`), emissor (`iss`) e `aal === 'aal2'` + `sub === ALLOWED_USER_ID`, e realiza gravações no Supabase usando o próprio JWT do usuário (com a chave pública `anon` no header `apikey`) para que o RLS permaneça 100% ativo, sem precisar de `SERVICE_ROLE_KEY` para gravação ordinária.
- **Motivo:** Cumpre a Seção 6 ("preferir gravar com o JWT do usuário, mantendo o RLS ativo") e reduz drasticamente o impacto caso o Worker sofra bug lógico.

## ADR-007: Permissões do OpenCode (`opencode.json`)
- **Data:** 04/12/2026
- **Decisão:** Configurar `opencode.json` na raiz do repositório com regras `deny` em `permission.read`, `permission.edit` e comandos `bash` comuns para `.env`, `.env.*`, `.dev.vars`, `.dev.vars.*`, chaves e backups, mantendo exceção `allow` explícita para `.env.example` e `.dev.vars.example`.
- **Motivo:** Requisito da Seção 4 para proteção do desenvolvimento com IA.

## ADR-008: npm Workspaces e Base Relativa no Vite
- **Data:** 04/12/2026
- **Decisão:** Usar npm workspaces na raiz (`frontend/` e `worker/`) com um `package-lock.json` único versionado, e configurar `base: process.env.VITE_BASE_PATH || './'` no `vite.config.js`.
- **Motivo:** Facilita execução unificada de `lint`, `test` e `build` no CI/CD, e `base: './'` permite publicar tanto em subdiretório do GitHub Pages quanto na raiz de um domínio ou preview local.

## ADR-009: Situação da Transação (`active`, `needs_review`, `removed_at_origin`)
- **Data:** 04/12/2026
- **Decisão:** Manter a coluna `status` visível no frontend. Transações `removed_at_origin` continuam listadas em Movimentações para auditoria, mas são excluídas de KPIs, gráficos, orçamento, MEI e contagem de transações. Transações `needs_review` entram nos totais normalmente e exibem um aviso com a ação "Marcar revisada".
- **Motivo:** Atender ao requisito de tratar alterações/remoções na origem e possíveis duplicidades sem apagar dados automaticamente, mantendo o usuário no controle.

## ADR-010: Importação OFX/CSV Usa o Mesmo RPC Idempotente da Sincronização
- **Data:** 04/12/2026
- **Decisão:** `importTransactionsBatch` e a restauração de backup chamam `upsert_synced_transactions`, em vez de `upsert` direto com `ignoreDuplicates`.
- **Motivo:** Reimportar um extrato atualiza registros alterados na origem, preserva categorias travadas manualmente, reativa transações removidas e sinaliza duplicidades entre fontes para revisão, sem sobrescrever edições manuais.

## ADR-011: Teto Anual MEI Sem Valor Fixo no Código
- **Data:** 04/12/2026
- **Decisão:** O perfil nasce com `preferences = {"theme":"light"}` (sem `meiAnnualLimit`). A página MEI exige que o usuário informe o teto aplicável ao seu enquadramento. Apenas os dados fictícios de demonstração usam um valor de exemplo.
- **Motivo:** Cumprir o requisito de limite anual configurável e não fixado no código. A migração `004_hardening.sql` altera o default para novos perfis.

## ADR-012: Falha Parcial por Conta na Sincronização
- **Data:** 04/12/2026
- **Decisão:** O Worker processa cada conta do Pluggy em um bloco isolado. Se uma conta falhar, as demais continuam; o resultado é `status: "partial"` com `failedAccounts`. Somente quando nenhuma conta é processada o endpoint retorna erro.
- **Motivo:** Atender ao requisito de tratar falha parcial e evitar que uma conta instável impeça a atualização das demais.

