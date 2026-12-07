# Meu Pluggy — Passo a Passo para Leigos

> Guia para conectar sua conta **Sicredi PJ (MEI)** ao painel usando o **Meu Pluggy** (uso pessoal, gratuito).
> Verificado na documentação oficial em **04/12/2026** e reconfirmado em **07/12/2026** (`meu.pluggy.ai/api-guide` e `docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use`).
> **Nunca cole Client Secret, senha ou código MFA em chats, prints ou no Git.**

---

## 1. O que é o Meu Pluggy (em linguagem simples)

O **Meu Pluggy** (`meu.pluggy.ai`) é um painel pessoal de Open Finance. Você autoriza seus bancos **uma vez** lá, e a Pluggy mantém essa conexão atualizada (em geral, diariamente). O painel deste projeto **não fala direto com o Sicredi**: ele lê, pela API da Pluggy, apenas o que o Meu Pluggy já sincronizou.

Fluxo resumido:

```
Sicredi  →  Meu Pluggy (você autoriza)  →  API Pluggy  →  Worker  →  Supabase  →  Painel
```

- **Custo:** gratuito para uso estritamente pessoal, até **5 conexões ativas**.
- **Validade da autorização:** cerca de **1 ano** (`consentExpiresAt`). Depois é preciso renovar no Meu Pluggy.
- **Aviso de "teste de 15 dias":** aparece no Dashboard da Pluggy, mas é voltado a planos comerciais. O uso pessoal continua funcionando depois do aviso.
- **Privacidade:** seus dados ficam no Meu Pluggy/Sicredi; este projeto grava apenas data, valor, tipo, descrição mascarada e identificadores — nunca o retorno bruto da API.

---

## 2. Antes de começar

Você vai precisar de:

1. **CPF do titular** e acesso ao **app ou internet banking do Sicredi** (para aprovar o consentimento).
2. Uma conta gratuita em [meu.pluggy.ai](https://meu.pluggy.ai).
3. Uma conta gratuita em [dashboard.pluggy.ai](https://dashboard.pluggy.ai) (portal de desenvolvedor).
4. O sistema já publicado (ou rodando local) e o Worker implantado.

> **Conta PJ x PF:** o Meu Pluggy foi pensado para pessoas físicas. Alguns bancos expõem a conta PJ/MEI no mesmo consentimento; outros não. Se o Sicredi PJ não aparecer ou falhar na autorização, use a importação **OFX/CSV** — ela é completa e não depende da Pluggy.

---

## 3. Passo 1 — Conectar o Sicredi no Meu Pluggy

1. Acesse [meu.pluggy.ai](https://meu.pluggy.ai) e crie sua conta gratuita.
2. Clique em **Conectar minha conta** (ou **Adicionar conexão**).
3. Busque **Sicredi**.
   - Se houver opção **PJ / Empresas / MEI**, escolha essa.
   - Se só aparecer a opção pessoal, tente mesmo assim; a autorização dirá quais contas serão compartilhadas.
4. Conclua o consentimento no app/portal do Sicredi (CPF, senha e aprovação).
5. Ao final, a conexão deve aparecer como **ativa** no Meu Pluggy.

Se o Sicredi pedir renovação ou expirar, refaça este passo. O painel mostrará um aviso quando o consentimento estiver perto de vencer.

---

## 4. Passo 2 — Criar a aplicação no Dashboard da Pluggy

1. Acesse [dashboard.pluggy.ai](https://dashboard.pluggy.ai) e entre **com a mesma conta** que você usa no Meu Pluggy (é isso que faz suas conexões aparecerem).
2. No menu, abra **Customização → Conectores**.
3. Se a seleção personalizada estiver ativa, pesquise `MeuPluggy`, abra o grupo **Pessoal → Conectores Diretos (Direct)** e ative o conector. Sem isso ele não aparece na etapa seguinte.
4. Abra **Aplicações → Nova aplicação** (ambiente de desenvolvimento).
5. Copie e guarde em local seguro:
   - **Client ID**
   - **Client Secret** — ele aparece **uma única vez**. Se perder, gere outro (**Gerar novo secret**).

> Essas duas credenciais valem para todas as suas conexões. Elas **não** vão para o frontend nem para o Git: ficam apenas como *secrets* do Cloudflare Worker.

---

## 5. Passo 3 — Conectar o item e copiar o `itemId`

1. Ainda na sua aplicação, abra a página **Demo** e clique em **Conectar Conta**.
2. No seletor de conector, escolha **`MeuPluggy`**.
   - **Não** escolha `Sicredi`, `Sandbox` ou `Pluggy Bank`: eles criam outro tipo de conexão e não enxergam o que você já autorizou.
   - Se o Dashboard pedir CPF e aprovação no banco de novo, é sinal de que você escolheu o conector do banco: volte e escolha **MeuPluggy**.
3. Faça login no Meu Pluggy e autorize o acesso. Cada banco conectado no Meu Pluggy vira um **item** aqui.
4. Ainda na página **Demo**, olhe a coluna da esquerda **Itens Conectados**.
5. Clique no item desejado: os detalhes mostram o **`itemId`** (UUID) com um botão de copiar. Esse é o seu `PLUGGY_ITEM_ID`.
6. Guarde o valor com segurança e cadastre diretamente no Worker (**nunca** cole em chat, print ou no Git):
   ```powershell
   cd worker
   npx wrangler secret put PLUGGY_ITEM_ID
   npx wrangler deploy
   ```

> O endpoint `GET /v2/items` **não** está disponível para contas do Meu Pluggy. Por isso o `itemId` precisa ser copiado manualmente e guardado.
> O sistema usa **um `itemId` por implantação**. Para uma única conta Sicredi PJ isso é suficiente.

---

## 6. Passo 4 — Cadastrar os secrets do Worker

No terminal, dentro de `worker/`:

```powershell
npx wrangler secret put PLUGGY_CLIENT_ID
npx wrangler secret put PLUGGY_CLIENT_SECRET
npx wrangler secret put PLUGGY_ITEM_ID
```

Cada comando abre uma pergunta interativa: cole o valor e pressione Enter. Depois publique:

```powershell
npx wrangler deploy
```

Confirme também os demais secrets exigidos:

```powershell
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put ALLOWED_USER_ID
npx wrangler secret put ALLOWED_ORIGIN
```

- `ALLOWED_USER_ID`: o **User UID** do seu usuário no Supabase (`Authentication → Users`).
- `ALLOWED_ORIGIN`: a origem exata do site, por exemplo `https://victorhugowille.github.io`.
- `SUPABASE_JWT_SECRET`: só se o seu projeto usar assinatura HS256 legada; projetos modernos usam JWKS automaticamente.

> Nunca crie um arquivo versionado com esses valores. Para desenvolvimento local use `worker/.dev.vars` (já ignorado pelo Git), copiando de `worker/.dev.vars.example`.

---

## 7. Passo 5 — Testar a sincronização

1. Publique o Worker e preencha `VITE_WORKER_URL` no `frontend/.env.local` (ou nas variáveis do GitHub Actions).
2. Entre no painel com e-mail, senha e **MFA (TOTP)**.
3. Abra **Configurações → Sincronização** e clique em **Sincronizar agora**.
4. O resultado esperado:
   - `success`: tudo sincronizado.
   - `partial`: alguma conta falhou; as demais foram atualizadas (o detalhe fica no histórico).
5. Abra **Movimentações** e confira se as transações apareceram.

A sincronização respeita um intervalo mínimo (padrão: 5 minutos) para proteger o plano gratuito.

---

## 8. Problemas comuns

| Sintoma | Causa provável | O que fazer |
| :--- | :--- | :--- |
| `401` / credenciais inválidas | Client ID/Secret errados ou regenerados | Copie novamente no Dashboard e atualize os secrets |
| `ITEM_NOT_FOUND` | `itemId` errado ou item removido | Reconecte no Meu Pluggy e copie o novo `itemId` |
| Consentimento expirado | Passou de ~1 ano ou o banco revogou | Renove no Meu Pluggy e atualize o `itemId` se mudar |
| Sicredi PJ não conecta | Restrição do fluxo pessoal para PJ | Use **Importar OFX/CSV** |
| `429` / muitas requisições | Rate limit ou intervalo mínimo | Aguarde alguns minutos e tente de novo |
| Painel mostra `DEMONSTRAÇÃO` | Variáveis do Supabase não configuradas | Preencha `frontend/.env.local` e reinicie o `npm run dev` |

---

## 9. Segurança e LGPD

- O **Client Secret** dá acesso de leitura aos seus dados. Trate como senha.
- Não compartilhe prints do Dashboard que mostrem as credenciais.
- Se desconfiar de vazamento, **gere um novo Client Secret** no Dashboard.
- Para revogar o acesso, desconecte o banco no Meu Pluggy e apague os secrets do Worker.
- Ao excluir dados no painel, o sistema remove os registros do Supabase, mas **não** revoga o consentimento bancário — isso é feito no Meu Pluggy/Sicredi.
