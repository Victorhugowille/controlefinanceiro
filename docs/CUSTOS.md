# Levantamento de Custos e Limites dos Planos Gratuitos

> Última verificação na documentação oficial: **04/12/2026**  
> Regra do projeto: **custo zero** — nenhum serviço pago, cartão de crédito obrigatório ou período de teste que expire.

| Serviço | Plano | Limites Atuais Verificados | Região / Observações | Risco de Custo |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase** | Free | - Até **2 projetos ativos**<br>- **500 MB** de banco PostgreSQL<br>- **50.000 MAUs** (Auth)<br>- **1 GB** File Storage<br>- **5 GB/mês** Egress<br>- **500.000** Edge Functions/mês<br>- **Pausa após 7 dias** de inatividade | Região **`sa-east-1` (São Paulo, Brasil)** disponível no plano gratuito. Sem cobrança automática ao pausar; reativação manual pelo painel. | **Zero** (não exige cartão; plano Free bloqueia excesso em vez de cobrar). |
| **Cloudflare Workers** | Free | - **100.000 requisições/dia** (reset 00:00 UTC)<br>- **10 ms CPU time** por invocação (I/O de rede não conta)<br>- **128 MB** de memória por isolate<br>- **50 subrequests** por invocação<br>- Static Assets com largura de banda ilimitada (se servidos diretamente sem acionar Worker script) | Global (edge Cloudflare). Não possui seleção exclusiva de região Brasil no plano gratuito (documentado na LGPD como transferência internacional). | **Zero** (retorna 429/Error 1027 ao atingir cota, sem cobrança). |
| **GitHub Pages / Actions** | GitHub Free | - Exige **repositório público** para GitHub Pages no plano Free<br>- **1 GB** tamanho máximo publicado (hard limit)<br>- **100 GB/mês** largura de banda (soft limit)<br>- **10 builds/hora** (não se aplica a deploy via GitHub Actions customizado)<br>- **10 min** timeout de deploy<br>- Actions ilimitadas para repositórios públicos | Hospedado nos EUA/infraestrutura GitHub (documentado na LGPD). Sem dados financeiros em código/builds. | **Zero** para repositório público. *Alternativa se quiser repositório privado:* hospedar arquivos estáticos no Cloudflare Workers Static Assets (Opção B). |
| **Meu Pluggy** | Uso Pessoal (`meu.pluggy.ai`) | - **Gratuito exclusivamente para uso pessoal** (vedado uso comercial/terceiros)<br>- Até **5 conexões ativas** do mesmo titular<br>- Atualização automática a cada **24 horas** (sem refresh manual sob demanda via API)<br>- Autorização Open Finance válida por **1 ano** (`consentExpiresAt`)<br>- Listagem de itens indisponível via API (`itemId` configurado via secret) | Dados financeiros obtidos via Open Finance Brasil. Compatibilidade específica com conta **Sicredi PJ (MEI)** precisa de validação prática (roteiro e e-mail em `docs/PENDENCIAS_MANUAIS.md`). | **Zero** dentro do limite de uso pessoal (até 5 conexões). |

## Bibliotecas Open Source Adotadas (Custo Zero)
Todas com licença permissiva (MIT / Apache-2.0 / ISC):
- `react`, `react-dom`, `react-router-dom` (MIT)
- `vite`, `@vitejs/plugin-react` (MIT)
- `recharts` (MIT)
- `lucide-react` (ISC)
- `@supabase/supabase-js` (MIT)
- `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom` (MIT)
- `eslint` (MIT)
- `wrangler` (MIT/Apache-2.0, devDependency para Cloudflare Workers)
