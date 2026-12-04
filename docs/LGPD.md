# Proteção de Dados Pessoais e Privacidade (LGPD — Lei nº 13.709/2018)

> **Declaração importante:** Este documento registra as medidas técnicas implementadas no sistema e os pontos que exigem avaliação jurídica caso o uso deixe de ser estritamente particular. **Não declaramos "conformidade integral com a LGPD" de forma automática.**

---

## 1. Escopo e Natureza do Tratamento
- **Finalidade:** controle financeiro pessoal e acompanhamento de faturamento anual MEI da conta Sicredi PJ do único titular autorizado.
- **Uso pessoal vs. dados de terceiros:** embora o painel seja de uso exclusivo do titular (sem venda ou oferta a terceiros), descrições de Pix e transferências podem conter nomes, CPF, CNPJ ou chaves Pix de terceiros.

---

## 2. Registro das Operações de Tratamento (ROPA Simplificado)

| Operação | Dados Tratados | Finalidade | Base Legal Proposta | Retenção |
| :--- | :--- | :--- | :--- | :--- |
| **Autenticação e MFA** | E-mail do titular, fator TOTP, UID (`auth.users`) | Controlar acesso privado com duplo fator | Uso estritamente particular / Execução de segurança | Enquanto a conta existir |
| **Sincronização / Importação Bancária** | Data, descrição mascarada, valor, conta, tipo, enquadramento (`pessoal`/`empresa`/`transferência`) | Consolidar fluxo de caixa e limite anual MEI | Uso particular e cumprimento de obrigação fiscal/contábil MEI (art. 7º, II / IX, sujeito à revisão jurídica) | Até exclusão manual pelo titular |
| **Auditoria de Segurança** | Evento (`login_aal2`, `sync_pluggy`, `import`, `export_csv`, `delete_all`), data/hora e contagem | Rastreabilidade de segurança sem expor valores ou descrições | Legítimo interesse em segurança | Enquanto a conta existir (ou mínimo 5 anos para incidentes) |

---

## 3. Medidas Técnicas Implementadas
1. **Minimização na entrada:** nunca armazenamos o retorno bruto da API do Pluggy; gravamos somente os campos essenciais ao painel.
2. **Mascaramento de identificadores pessoais:** `maskSensitiveData()` mascara CPF, CNPJ, e-mails, telefones `+55` e chaves aleatórias Pix (UUID) presentes nas descrições antes de exibir na pré-visualização ou persistir no banco.
3. **Sem rastreadores:** zero cookies de terceiros, zero analytics, zero publicidade e `<meta name="referrer" content="no-referrer">`.
4. **Direitos do titular na UI:**
   - Acesso e correção (páginas `Movimentações`, `Categorias`, `MEI`).
   - Portabilidade/exportação (CSV protegido contra injeção de fórmulas e Backup JSON em `Configurações`).
   - Eliminação completa (`Apagar todos os dados financeiros` em `Configurações`).
   - Revogação de consentimento bancário (orientação e link direto para `meu.pluggy.ai`).
5. **Rastreabilidade sem exclusão automática:** transações removidas na origem permanecem visíveis com status próprio, mas fora dos totais; possíveis duplicidades ficam em `needs_review` até conferência manual.
6. **Página de Privacidade:** `/privacidade` em linguagem simples, acessível antes e depois do login.

---

## 4. Localização dos Dados e Transferências Internacionais
- **Supabase:** configurar na criação do projeto na região **`sa-east-1` (São Paulo, Brasil)**, disponível no plano gratuito.
- **Cloudflare Workers:** executa na rede de borda global da Cloudflare (processamento transitório em memória sob TLS durante o `/sync`, configurando transferência internacional de dados).
- **GitHub Pages:** hospedagem estática nos EUA/CDN GitHub (armazena apenas código-fonte público e interface estática; **nenhum dado financeiro** sem login).
- **Meu Pluggy:** infraestrutura Open Finance Brasil.

---

## 5. O que Exige Revisão Jurídica (fora do escopo técnico)
- Validação jurídica da base legal aplicável caso o sistema passe a ser compartilhado com terceiros (ex.: contador) ou usado fora da esfera exclusivamente pessoal.
- Adequação formal de cláusulas contratuais padrão (DPAs) com provedores caso haja uso empresarial ampliado.
- Enquadramento formal como agente de tratamento de pequeno porte (Resolução CD/ANPD nº 2/2022) para prazos regulatórios.
