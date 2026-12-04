# Segurança da Aplicação (Referência OWASP ASVS)

Este documento descreve o modelo de ameaças, os controles implementados e as limitações conhecidas do **Meu Controle Financeiro**, tendo a **OWASP ASVS (Application Security Verification Standard)** como referência (Capítulos V2 Autenticação, V3 Sessão, V4 Controle de Acesso, V5 Validação, V7 Logs/Erros, V13 API, V14 Configuração).

---

## 1. Arquitetura de Confiança e Segredos
- **Frontend estático (GitHub Pages):** contém apenas `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (chave pública `anon`/`publishable`) e `VITE_WORKER_URL`. **Nenhum segredo administrativo ou bancário existe no cliente.**
- **Cloudflare Worker:** armazena `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_ITEM_ID`, `ALLOWED_USER_ID` e `ALLOWED_ORIGIN` exclusivamente como *Secrets* no Workers.
- **Supabase (PostgreSQL + Auth):** cadastro público desativado (`enable_signup = false`); acesso aos dados somente via RLS exigindo `auth.uid() = user_id` e MFA (`aal2`).

---

## 2. Modelo de Ameaças

| Ameaça | Vetor | Controle Implementado |
| :--- | :--- | :--- |
| **Acesso não autorizado por terceiros** | Criação de nova conta ou uso de outra conta Supabase | Cadastro público desativado; RLS restringe por `auth.uid() = user_id`; Worker confere `sub === ALLOWED_USER_ID`. |
| **Comprometimento de senha (AAL1)** | Credencial vazada usada sem 2º fator | MFA (TOTP) obrigatório: frontend redireciona `aal1` para `/mfa-verify` ou `/mfa-enroll`; RLS e Worker rejeitam qualquer JWT sem `aal = 'aal2'`. |
| **Vazamento de segredos no repositório público** | Commit acidental de `.env`, `.dev.vars` ou `service_role` | `.gitignore`, `opencode.json` bloqueando leitura pela IA, `.env.example` sem valores, `scripts/check-secrets.mjs` no CI e no local. |
| **Abuso do endpoint `/sync` (DoS / cota)** | Chamadas repetidas ou de origens externas | CORS restrito a `ALLOWED_ORIGIN`, rate limiting por IP, intervalo mínimo entre sincronizações (`MIN_SYNC_INTERVAL_SECONDS`), limite de páginas por invocação no Pluggy. |
| **XSS e injeção em exportação** | Descrição maliciosa em extrato OFX/CSV/Pluggy | Proibido `dangerouslySetInnerHTML`; React escapa conteúdo por padrão; exportação CSV protege contra *formula injection* (`=`, `+`, `-`, `@`, `\t`, `\r`); CSP restritiva. |
| **Escalonamento de privilégio no Worker** | Bug no Worker expondo tabela inteira | Worker grava no Supabase usando o próprio **JWT do usuário** (nunca `service_role`), mantendo RLS e `SECURITY INVOKER` ativos. |
| **Exposição de dados em logs** | Impressão de tokens, extratos, CPF/CNPJ ou valores | Worker registra apenas nome do evento, status e contagem numérica; erros retornam mensagens genéricas em português sem stack trace. |
| **Duplicidade após mudança de `itemId` ou reimportação** | Renovação do consentimento muda IDs; extrato reimportado com dados alterados | Upsert idempotente preserva categoria manual, atualiza registros alterados e marca `needs_review` quando há duplicidade entre fontes ou `external_id` diferente com mesma descrição. Nada é apagado automaticamente. |
| **Falha de uma conta na sincronização** | Erro/timeout em uma conta do Pluggy | Processamento isolado por conta; demais contas continuam e o resultado é `partial` com `failedAccounts`. |

---

## 3. Limitações da CSP no GitHub Pages (Opção A)
O GitHub Pages não permite definir cabeçalhos HTTP personalizados. Por isso, a Content Security Policy é aplicada via `<meta http-equiv="Content-Security-Policy">` em `frontend/index.html`:
- **O que funciona via `<meta>`:** `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `connect-src` restrito a Supabase/Worker, `img-src 'self' data:` (necessário para QR Code TOTP).
- **O que NÃO funciona via `<meta>` (limitação documentada):** diretivas `frame-ancestors`, `report-uri` e cabeçalhos HTTP como `Strict-Transport-Security (HSTS)` e `X-Frame-Options` não são suportados via meta tag no HTML.
- **Mitigação opcional:** caso deseje cabeçalhos HTTP completos de segurança, utilize a **Opção B** (hospedagem estática no Cloudflare Workers).

---

## 4. Checklist de Verificação (OWASP ASVS)
- [x] V2: Autenticação por senha forte + MFA TOTP (`aal2`), sem cadastro público.
- [x] V3: Fluxo PKCE compatível com `HashRouter` e logout explícito.
- [x] V4: RLS habilitado e forçado (`FORCE ROW LEVEL SECURITY`) em todas as 8 tabelas para `select`, `insert`, `update` e `delete`, exigindo `auth.uid()` e `aal2`.
- [x] V4/V13: Worker valida assinatura JWT (JWKS ou HMAC), `exp`, `iss`, `aud`, `aal2` e `ALLOWED_USER_ID`.
- [x] V5: Validação de tamanho (<= 2 MB) e extensão (`.ofx`, `.csv`), sanitização CSV contra formula injection, ausência de `dangerouslySetInnerHTML`.
- [x] V5/V13: Deduplicação idempotente por `(user_id, account_id, source, external_id)`, sinalização de `needs_review` sem exclusão automática e tratamento de `removed_at_origin` fora dos totais.
- [x] V7: Erros genéricos sem stack trace e logs livres de tokens/dados bancários.
- [x] V14: Lockfile versionado, `npm audit`, Dependabot configurado e verificação automatizada de segredos no CI.
