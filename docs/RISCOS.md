# Riscos Identificados do Projeto

> Levantamento inicial — Etapa 0 (04/12/2026)

| ID | Risco | Probabilidade | Impacto | Mitigação Planejada |
| :--- | :--- | :--- | :--- | :--- |
| **R-01** | **Incompatibilidade de Sicredi PJ (MEI) no Meu Pluggy gratuito** | Média | Alto | Não presumir compatibilidade. Manter importação OFX/CSV como fluxo completo e autônomo de primeira classe. Preparar e-mail para `meu-suporte@pluggy.ai` e roteiro de teste prático em `docs/PENDENCIAS_MANUAIS.md`. |
| **R-02** | **Pausa automática do Supabase após 7 dias sem tráfego** | Alta | Médio | Documentar passo a passo de reativação no painel e exibir mensagem clara e amigável na interface caso a conexão com o Supabase falhe por projeto pausado. |
| **R-03** | **Ausência de backup automático no Supabase Free** | Alta | Alto | Implementar exportação manual completa (JSON/CSV protegido) na aba Configurações/Privacidade e rotina documentada + testada de restauração; nunca versionar backups. |
| **R-04** | **Limite de 50 subrequests e 10 ms CPU no Cloudflare Workers Free** | Média | Médio | Processar transações em lotes e evitar loops excessivos de subrequests por chamada; usar paginação com cursor `/v2/transactions` e upsert em lote no Supabase (`POST /rest/v1/transactions?on_conflict=...`). |
| **R-05** | **Exposição acidental em repositório público (Opção A — GitHub Pages)** | Baixa | Crítico | `.gitignore` rigoroso, `.env.example` sem valores reais, verificação de segredos no GitHub Actions, `opencode.json` bloqueando leitura de segredos, nenhum dado financeiro sem autenticação e modo demonstração totalmente isolado. |
| **R-06** | **Vazamento de dados pessoais de terceiros em descrições Pix/TED (LGPD)** | Média | Alto | Minimização na entrada (Worker e importador OFX/CSV): nunca salvar retorno bruto da API e mascarar CPF, CNPJ e chaves Pix presentes nas descrições antes da persistência. |
| **R-07** | **Mudança de `itemId` ou expiração de consentimento (`consentExpiresAt`) no Meu Pluggy** | Média | Médio | Exibir `consentExpiresAt` na UI com alerta preventivo (30 dias) e aviso de expirado; reconciliar contas por `external_id` e nome/instituição; transações com `external_id` diferente e mesma data/valor/descrição são marcadas `needs_review` para conferência, sem exclusão automática. |
| **R-08** | **Limitação de CSP via `<meta>` no GitHub Pages** | Alta | Médio | GitHub Pages não permite customizar cabeçalhos HTTP (`Content-Security-Policy`, `X-Frame-Options`, `Strict-Transport-Security`). Diretivas como `frame-ancestors` não funcionam em `<meta>`; documentar claramente em `docs/SEGURANCA.md` e oferecer Opção B (Cloudflare Workers Static Assets) caso o usuário queira cabeçalhos HTTP completos. |
