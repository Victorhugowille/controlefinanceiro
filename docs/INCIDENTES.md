# Plano de Resposta a Incidentes de Segurança (Resolução CD/ANPD nº 15/2024)

Este documento define o procedimento de resposta caso ocorra incidente envolvendo acesso não autorizado, vazamento de credenciais ou exposição de dados pessoais tratados pelo painel.

---

## 1. Prazos Legais (Resolução CD/ANPD nº 15/2024)
Conforme o Regulamento de Comunicação de Incidente de Segurança aprovado pela **Resolução CD/ANPD nº 15, de 24 de abril de 2024**:
1. **Regra geral de comunicação (risco ou dano relevante):** comunicar à ANPD e aos titulares afetados no prazo de **3 (três) dias úteis**, contados da ciência do incidente.
2. **Agentes de tratamento de pequeno porte (Resolução CD/ANPD nº 2/2022 — inclui MEI/microempresas quando aplicável):** o prazo é contado em **dobro**, ou seja, **até 6 (seis) dias úteis**.
3. **Registro interno obrigatório:** manter registro de **todos os incidentes de segurança** (inclusive os que não exigiram comunicação à ANPD) por no mínimo **5 (cinco) anos** a partir da data do registro.

---

## 2. Classificação e Detecção
Sinais de alerta:
- Eventos incomuns em `audit_log` ou falhas repetidas em `sync_history`.
- Uso inesperado de cota no Cloudflare Workers ou Supabase.
- Suspeita de exposição de segredo (`PLUGGY_CLIENT_SECRET`, `SUPABASE_JWT_SECRET`, senha/TOTP) ou arquivo de backup.

---

## 3. Passo a Passo de Contenção Imediata (Primeiras 2 Horas)
1. **Revogar credenciais e acessos:**
   - No Supabase: revogar sessões ativas do usuário, redefinir senha e recadastrar fator TOTP; rotacionar chaves se aplicável.
   - No Cloudflare Workers: atualizar imediatamente os secrets (`npx wrangler secret put ...`) ou desativar a rota `/sync`.
   - No Meu Pluggy (`meu.pluggy.ai` e Dashboard Pluggy): revogar o consentimento bancário e rotacionar `CLIENT_SECRET`.
2. **Preservar evidências:** exportar `audit_log` e logs do Cloudflare/Supabase sem alterar carimbos de data/hora.
3. **Avaliar risco/dano relevante:** verificar se dados pessoais de terceiros (descrições Pix/transferências) ou dados bancários ficaram acessíveis a terceiros não autorizados.

---

## 4. Comunicação e Registro (3 ou 6 Dias Úteis / 5 Anos)
- Caso haja risco ou dano relevante a titulares terceiros, protocolar comunicação formal à ANPD (via peticionamento eletrônico) e notificar os titulares afetados dentro de **3 dias úteis** (ou **6 dias úteis** se enquadrado como agente de pequeno porte), informando natureza dos dados, medidas de contenção e contato.
- Registrar o incidente em arquivo local seguro (fora do repositório Git público!) contendo: data da ciência, descrição do ocorrido, dados afetados, avaliação de risco, medidas adotadas e data de eventual comunicação — mantendo guarda por **no mínimo 5 anos**.
