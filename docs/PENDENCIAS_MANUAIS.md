# Pendências Manuais do Usuário

Este arquivo reúne tudo o que depende exclusivamente de você (criação de contas, segredos, consentimento bancário e escolha de publicação). O desenvolvimento do sistema não fica travado: utilizamos modo demonstração e mocks locais até você concluir estas etapas.

> **Ação necessária para o login sem MFA (07/12/2026):**
> 1. No **Supabase → SQL Editor**, execute `supabase/migrations/005_disable_mfa_requirement.sql`.
> 2. O Worker precisa ser republicado com o código novo (sem exigir `aal2`). O deploy pode ser feito por `cd worker && npx wrangler deploy` (ou pelo painel do Cloudflare).
> 3. Só depois disso o painel mostrará os dados entrando apenas com e-mail + senha.

---

## 1. Supabase (Banco de Dados e Autenticação)
1. Acesse [supabase.com](https://supabase.com), crie/entre na sua conta gratuita (sem cartão).
2. Crie um novo projeto selecionando a região **South America (São Paulo) — `sa-east-1`**.
3. Em **Authentication → Providers → Email**:
   - Mantenha Email habilitado.
   - Em **Authentication → Sign In / Up** (ou User Signups): **desative o cadastro público ("Allow new users to sign up" = OFF)**.
   - > **Verificado em 07/12/2026:** o projeto atual ainda está com `disable_signup = false` (cadastro público **ligado**). Desative na interface; só é possível mudar com acesso ao painel/credencial administrativa.
4. Em **Authentication → Multi-Factor Authentication**:
   - O MFA **não é mais exigido** pelo aplicativo (decisão de 07/12/2026). Pode deixar o TOTP desabilitado.
   - Se quiser reativar a segunda etapa no futuro, será necessário reaplicar `aal2` na RLS, no Worker e no frontend.
5. Em **Authentication → Users**:
   - Clique em **Add user → Create new user** e cadastre o seu e-mail e uma **senha longa e exclusiva**.
   - Anote o **User UID** (UUID) gerado para configurar como `ALLOWED_USER_ID` no Worker.
6. Em **Project Settings → API**:
   - Copie a **Project URL** (`VITE_SUPABASE_URL`) e a chave pública **`anon` / `publishable`** (`VITE_SUPABASE_ANON_KEY`).
   - **Nunca** coloque a `service_role` key no frontend.
7. Execute as migrações SQL da pasta `supabase/migrations/` no **SQL Editor** do Supabase, na ordem `001`, `002`, `003`, `004` e **`005_disable_mfa_requirement.sql`**.
   - A migração `005` é a que **remove a exigência de MFA** (`aal2`) da RLS e da função de sincronização. Sem ela, o login só com senha autentica, mas o painel fica sem dados.
8. No primeiro acesso, entre apenas com **e-mail + senha**. Não há mais cadastro de TOTP.
9. Na página **MEI**, informe o teto anual aplicável ao seu enquadramento. Ele não vem fixo no código e fica salvo nas preferências do perfil.

---

## 2. Cloudflare Workers (Backend API)
1. Acesse [dash.cloudflare.com](https://dash.cloudflare.com) e crie/entre na conta gratuita.
2. No diretório `worker/`, faça login via terminal: `npx wrangler login`.
3. Cadastre os segredos diretamente no terminal (nunca em arquivos versionados):
   ```bash
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_ANON_KEY
   npx wrangler secret put SUPABASE_JWT_SECRET
   npx wrangler secret put ALLOWED_USER_ID
   npx wrangler secret put ALLOWED_ORIGIN
   npx wrangler secret put PLUGGY_CLIENT_ID
   npx wrangler secret put PLUGGY_CLIENT_SECRET
   npx wrangler secret put PLUGGY_ITEM_ID
   ```
   *Projetos modernos do Supabase usam JWKS público automaticamente; se o seu projeto usar assinatura HS256 legada, cadastre também `SUPABASE_JWT_SECRET`.*
   - > **Verificado em 07/12/2026:** os segredos `ALLOWED_ORIGIN`, `ALLOWED_USER_ID`, `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_ITEM_ID`, `SUPABASE_ANON_KEY` e `SUPABASE_URL` já existem no Worker `meu-controle-financeiro-worker`. O `PLUGGY_ITEM_ID` foi cadastrado em 07/12/2026 (valor não versionado); o item MeuPluggy está com consentimento válido até 07/12/2027.

---

## 3. Meu Pluggy — Validação de Compatibilidade Sicredi PJ (MEI)

### 3.1 Mensagem pronta para enviar a `meu-suporte@pluggy.ai`
> **Assunto:** Dúvida sobre compatibilidade de conta Sicredi PJ (MEI) no Meu Pluggy (uso pessoal)
>
> Olá, equipe Pluggy!
>
> Estou configurando uma integração estritamente pessoal usando o **Meu Pluggy** (`meu.pluggy.ai`), dentro do limite gratuito para uso próprio (sem fins comerciais e sem terceiros).
>
> Gostaria de confirmar se a conta **Sicredi PJ (MEI)** é compatível com a conexão via **Meu Pluggy** no plano gratuito para uso pessoal, e se há alguma particularidade no fluxo de consentimento Open Finance para contas MEI do Sicredi (por exemplo, uso de CNPJ vs. CPF do titular na autorização).
>
> Muito obrigado!

### 3.2 Roteiro de Teste Prático (após resposta ou para testar agora)
1. Acesse [meu.pluggy.ai](https://meu.pluggy.ai) e entre com sua conta pessoal.
2. Clique em **Conectar Minha Conta**, busque por **Sicredi** (verifique se aparece opção PJ/Empresas ou Open Finance cooperado).
3. Tente concluir o fluxo de consentimento no app/portal Sicredi.
4. No [Dashboard da Pluggy](https://dashboard.pluggy.ai):
   - Vá em **Customização → Conectores** e ative o conector **`MeuPluggy`** (grupo *Pessoal / Direct Connectors*).
   - Em **Aplicações → sua aplicação → Demo**, conecte usando o conector **`MeuPluggy`**.
   - Localize o item espelhado e copie o **`itemId`**.
5. Caso o Sicredi PJ (MEI) não conecte ou retorne erro de titularidade/PJ no fluxo pessoal, **não há bloqueio de uso do sistema**: utilize a importação oficial de extratos **OFX/CSV** do Sicredi como fluxo principal.

---

## 4. Publicação (Escolha pendente — Seção 8)
Antes de publicar em produção, será necessário escolher entre:
- **Opção A (padrão preparado):** GitHub Pages com **repositório público** (zero segredos e zero dados reais no repositório/histórico).
- **Opção B:** Repositório **privado** com hospedagem gratuita dos arquivos estáticos no **Cloudflare Workers**.
