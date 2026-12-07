<<<<<<< HEAD
# Meu Controle Financeiro (Sicredi PJ MEI)

Painel financeiro privado de usuário único para acompanhar entradas, saídas, orçamento por categoria e faturamento anual MEI, com custo zero, autenticação forte (MFA TOTP / `aal2`), proteção de dados (LGPD) e integração opcional via Meu Pluggy ou importação OFX/CSV.

---

## 1. Visão Geral da Arquitetura

- **Frontend (`frontend/`):** React + Vite + JavaScript puro (`.js`/`.jsx`), `HashRouter`, Recharts, Lucide React, CSS moderno (temas claro/escuro).
- **Banco e Autenticação (`supabase/`):** PostgreSQL com Row Level Security (RLS) exigindo `auth.uid()` e MFA (`aal2`), cadastro público desativado.
- **Backend (`worker/`):** Cloudflare Worker validando JWT (`aal2` + `ALLOWED_USER_ID`), CORS restrito, rate limit e sincronização segura com o Meu Pluggy.
- **Modo Demonstração:** dados 100% fictícios isolados em memória, com aviso visível `DEMONSTRAÇÃO` quando não conectado ao Supabase.

---

## 2. Pré-requisitos e Instalação Local

1. Instale **Node.js 22+** e **Git**.
2. Na raiz do projeto, instale todas as dependências:
   ```bash
   npm ci
   ```
3. Para testar localmente no **Modo Demonstração** (sem precisar criar contas ainda):
   ```bash
   npm run dev
   ```
   Abra o endereço exibido no terminal (ex.: `http://localhost:5173`).

---

## 3. Configurando o Supabase (Gratuito — Região `sa-east-1`)

1. Crie um projeto gratuito em [supabase.com](https://supabase.com) escolhendo a região **South America (São Paulo) — `sa-east-1`**.
2. Em **Authentication → Sign In / Up**, **desative** o cadastro público (*Allow new users to sign up = OFF*).
3. Em **Authentication → Multi-Factor Authentication**, habilite **TOTP (App Authenticator)**.
4. Em **Authentication → Users**, crie o seu único usuário com e-mail e senha forte. Anote o **User UID**.
5. No **SQL Editor**, execute na ordem os arquivos en `supabase/migrations/`: 
   - `001_initial_schema.sql`
   - `002_rls_policies.sql`
   - `003_sync_rpc.sql`
   - `004_hardening.sql`
6. (Opcional recomendado) Execute `supabase/tests/rls_verification.sql` no SQL Editor para comprovar no banco real que `anon`, `aal1` e outro usuário não acessam nenhuma linha.
7. Crie o arquivo local de variáveis e preencha apenas com chaves públicas:
   ```powershell
   Copy-Item frontend\.env.example frontend\.env.local
   notepad frontend\.env.local
   ```
   - `VITE_SUPABASE_URL`: **Project Settings → API Keys** (ou **API**) → *Project URL*.
   - `VITE_SUPABASE_ANON_KEY`: a chave pública **`anon`** ou **`publishable`**. **Nunca** use a `service_role`.
   - `VITE_WORKER_URL`: deixe em branco até publicar o Worker.
   - `VITE_CONTACT_EMAIL`: opcional, aparece na página de Privacidade.

   > Enquanto as variáveis estiverem vazias, o app abre em **Modo Demonstração**. Depois de editar o `.env.local`, pare o `npm run dev` (Ctrl+C) e inicie novamente. Esse arquivo é ignorado pelo Git e nunca deve ser enviado ao repositório.

### Sobre a Pausa de 7 Dias e Backups no Plano Gratuito

- **Pausa automática:** projetos gratuitos sem tráfego por 7 dias são pausados sem perda de dados. Basta abrir o painel do Supabase e clicar em **Restore project**.
- **Backups manuais:** o plano gratuito não faz backup automático. Use **Configurações → Exportar Backup JSON** periodicamente e guarde o arquivo em local seguro (nunca no Git). Para testar a restauração, use **Configurações → Restaurar Backup JSON** (pode ser testado primeiro no Modo Demonstração).

---

## 4. Configurando o Cloudflare Workers (Backend Gratuito)

1. Entre na pasta `worker/` e autentique no Wrangler:
   ```bash
   cd worker
   npx wrangler login
   ```
2. Cadastre os segredos diretamente pelo terminal (nunca em arquivos versionados):
   ```bash
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_ANON_KEY
   npx wrangler secret put ALLOWED_USER_ID
   npx wrangler secret put ALLOWED_ORIGIN
   npx wrangler secret put PLUGGY_CLIENT_ID
   npx wrangler secret put PLUGGY_CLIENT_SECRET
   npx wrangler secret put PLUGGY_ITEM_ID
   ```
   *(Se o seu projeto Supabase usar assinatura HS256 legada, cadastre também `SUPABASE_JWT_SECRET`; projetos modernos usam JWKS público automaticamente).*
3. Publique o Worker:
   ```bash
   npx wrangler deploy
   ```

---

## 5. Conectando o Meu Pluggy (Uso Pessoal) e Sicredi PJ

> **Nunca usou a Pluggy?** Siga o guia ilustrado passo a passo em **`docs/PLUGGY_PASSO_A_PASSO.md`** (criar conta, conectar o Sicredi, ativar o conector `MeuPluggy`, copiar `itemId` e cadastrar os secrets).

- O Meu Pluggy é gratuito para **uso estritamente pessoal** (até 5 conexões) e **atualiza automaticamente a cada 24h** (o botão no painel apenas busca o que o Meu Pluggy já sincronizou).
- A autorização dura **1 ano** (`consentExpiresAt`).
- A compatibilidade específica de **Sicredi PJ (MEI)** pelo caminho gratuito deve ser validada conforme o roteiro e modelo de e-mail em `docs/PENDENCIAS_MANUAIS.md`.
- Caso não seja compatível, a página **Importar OFX/CSV** funciona de forma completa e independente.

### Comportamentos importantes

- **Teto MEI:** não há valor fixo no código. Ao abrir **MEI**, informe o limite anual aplicável ao seu enquadramento; ele fica salvo nas preferências do seu perfil.
- **Removidas na origem:** transações que deixaram de existir no banco ficam marcadas como `removed_at_origin`, continuam visíveis em **Movimentações** para auditoria e são excluídas dos totais, gráficos, orçamento e MEI.
- **Revisar duplicidade:** quando a mesma movimentação aparece com outra origem (Pluggy x OFX/CSV) ou com `external_id` alterado após renovação do `itemId`, o sistema marca `needs_review`. Nada é apagado automaticamente; use **Marcar revisada** após conferir.
- **Falha parcial:** se uma conta do Pluggy falhar, as demais continuam sendo sincronizadas e o status retornado é `partial` com a quantidade de contas com falha.

---

## 6. Publicação — Opção A escolhida (GitHub Pages)

- **Repositório público:** <https://github.com/Victorhugowille/controlefinanceiro>
- **URL do painel após publicar:** <https://victorhugowille.github.io/controlefinanceiro/>
- O repositório é público apenas com código e dados fictícios; nenhum segredo ou extrato real é versionado.

### Configuração única no GitHub (interface web)

1. Envie o código para a branch `main`. O workflow **`.github/workflows/deploy.yml`** roda automaticamente (lint, testes, build e publicação). Ele é o **único** workflow de Pages — não crie outro, pois dois deploys disputam o mesmo ambiente.
2. Em **Settings → Pages → Build and deployment → Source**, selecione **GitHub Actions** (só precisa fazer isso uma vez).
3. **Nenhuma variável é obrigatória.** As chaves públicas (`supabaseUrl`, `supabaseAnonKey` e `workerUrl`) já ficam embutidas em `frontend/src/config/publicConfig.js`, que é o fallback usado quando as variáveis `VITE_*` não existem no build.
4. Opcional: se quiser trocar valores sem alterar o código, crie em **Settings → Secrets and variables → Actions → Variables** as variáveis `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_WORKER_URL` e `VITE_CONTACT_EMAIL` (elas têm prioridade sobre o fallback).
5. O deploy usa `frontend/dist` com o base path `/controlefinanceiro/`, compatível com o subdiretório do projeto.

> A chave `anon`/`publishable` do Supabase é pública por definição e pode ficar no bundle. **Nunca** coloque a `service_role` no frontend.
> **Alternativa (Opção B):** repositório privado com os arquivos de `frontend/dist` no Cloudflare Workers Static Assets (também gratuito).

---

## 7. Comandos de Verificação

```bash
npm run lint
npm test
npm run build
node scripts/check-secrets.mjs
npm audit --omit=dev --audit-level=high
```

---

## 8. Documentação Complementar

- `docs/SEGURANCA.md` — Modelo de ameaças, OWASP ASVS e limitações da CSP.
- `docs/LGPD.md` — Registro das operações de tratamento, minimização e retenção.
- `docs/INCIDENTES.md` — Plano de resposta (Resolução CD/ANPD nº 15/2024).
- `docs/CUSTOS.md` — Limites dos planos gratuitos verificados em 04/12/2026.
- `docs/PENDENCIAS_MANUAIS.md` — Passo a passo manual e e-mail para o suporte Pluggy.
- `docs/PLUGGY_PASSO_A_PASSO.md` — Guia para quem nunca usou o Meu Pluggy (conexão do Sicredi, credenciais, `itemId` e erros comuns).