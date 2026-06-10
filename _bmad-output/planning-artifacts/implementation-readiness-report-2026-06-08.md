---
stepsCompleted: ['step-01-document-discovery', 'step-02-prd-analysis', 'step-03-epic-coverage-validation', 'step-04-ux-alignment', 'step-05-epic-quality-review', 'step-06-final-assessment']
status: complete
filesIncluded:
  prd: '_bmad-output/planning-artifacts/prd-integrador-xml-001/prd.md'
  architecture: '_bmad-output/planning-artifacts/architecture.md'
  epics: '_bmad-output/planning-artifacts/epics.md'
  ux_design: '_bmad-output/planning-artifacts/ux-designs/ux-Integrador-XML-2026-06-08/DESIGN.md'
  ux_experience: '_bmad-output/planning-artifacts/ux-designs/ux-Integrador-XML-2026-06-08/EXPERIENCE.md'
---

# Implementation Readiness Assessment Report

**Date:** 2026-06-08
**Project:** Integrador-XML

---

## PRD Analysis

### Functional Requirements (48 total)

**RF-01 — Autenticação e Controle de Acesso**
- RF-01.1: O sistema deve autenticar usuários via Firebase Authentication
- RF-01.2: Usuários com role `admin` têm acesso irrestrito a todos os tenants
- RF-01.3: Usuários não-admin acessam apenas os tenants vinculados ao seu perfil (`allowedClientIds`, `clientIds`)
- RF-01.4: Acesso pode ser concedido via vinculação direta ou por grupos de acesso
- RF-01.5: Toda operação em um tenant deve verificar permissão antes de executar

**RF-02 — Gestão de Tenants**
- RF-02.1: Tenants são criados e gerenciados exclusivamente pelo time interno (admin)
- RF-02.2: Cada tenant possui identificador único e dados isolados dos demais
- RF-02.3: O sistema deve suportar múltiplos tenants ativos simultaneamente sem interferência de dados

**RF-03 — Gestão de Usuários**
- RF-03.1: Admins podem criar usuários e vinculá-los a um ou mais tenants
- RF-03.2: Admins podem organizar usuários em grupos, concedendo acesso a múltiplos tenants via grupo
- RF-03.3: A vinculação e desvinculação de usuários a tenants é operação exclusiva de admin

**RF-04 — Configuração de Credenciais Avalara**
- RF-04.1: Cada tenant possui credenciais Avalara independentes para sandbox e produção (client_id e client_secret)
- RF-04.2: As credenciais são armazenadas de forma segura via Secret Manager
- RF-04.3: Admins podem cadastrar, atualizar e excluir credenciais de um tenant
- RF-04.4: O sistema gerencia automaticamente o ciclo de vida do token OAuth 2.0 (obtenção e refresh)
- RF-04.5: Credenciais de sandbox e produção são completamente isoladas

**RF-05 — Upload e Validação de XML**
- RF-05.1: O sistema aceita upload de XMLs de NFe (modelo 55) e CTe (modelo 57)
- RF-05.2: Validação rápida deve rejeitar arquivos acima de 10MB antes de qualquer processamento
- RF-05.3: O sistema deve validar se o XML possui estrutura válida para o modelo informado
- RF-05.4: XMLs inválidos devem ser rejeitados com mensagem de erro clara antes de criar registro de log
- RF-05.5: O usuário deve selecionar explicitamente o ambiente (sandbox/produção) antes do upload
- RF-05.6: A seleção do ambiente de produção deve exigir confirmação explícita do usuário

**RF-06 — Conversão XML → JSON**
- RF-06.1: O sistema converte o XML fiscal para o formato JSON aceito pela API do Avalara Tax Compliance
- RF-06.2: A conversão é realizada por um pipeline de plugins de mapeamento configurável por modelo
- RF-06.3: Plugins de mapeamento podem ser ativados, desativados e ordenados por admins
- RF-06.4: O sistema suporta tax code overrides por tenant
- RF-06.5: Tax code overrides podem ser carregados em lote via planilha Excel
- RF-06.6: A versão do conjunto de regras de mapeamento utilizada em cada integração é registrada

**RF-07 — Versionamento de Regras Fiscais**
- RF-07.1: O sistema mantém múltiplas versões de regras fiscais por modelo (55 e 57)
- RF-07.2: Apenas uma versão pode estar ativa por modelo em cada tenant
- RF-07.3: Versões podem ser ativadas, desativadas e marcadas como deprecadas
- RF-07.4: O sistema registra qual versão de regra foi aplicada em cada integração
- RF-07.5: É possível realizar rollback para uma versão anterior com registro do motivo
- RF-07.6: O histórico completo de aplicações de regras é preservado

**RF-08 — Integração com Avalara Tax Compliance**
- RF-08.1: O sistema envia o JSON convertido para o endpoint correto conforme o ambiente
- RF-08.2: O sistema consulta o status do documento enviado via polling assíncrono
- RF-08.3: O resultado da integração é armazenado no log
- RF-08.4: O sistema implementa idempotência (mesmo hash + tenant + modelo não reprocessado)
- RF-08.5: Em caso de falha, o usuário pode acionar reprocessamento manual
- RF-08.6: O sistema gerencia uma fila de tarefas para execução do polling de forma assíncrona

**RF-09 — Logs e Auditoria**
- RF-09.1: Cada integração gera um registro de log com: status, timestamps, modelo, ambiente, usuário, versão de regra
- RF-09.2: Logs são exibidos em painel com filtros por status, data, modelo e cliente
- RF-09.3: O sistema mantém log de auditoria de ações administrativas
- RF-09.4: Logs são segregados por tenant
- RF-09.5: Admins têm acesso centralizado a logs de todos os tenants

**RF-10 — Ciclo de Vida e Retenção de Dados**
- RF-10.1: O sistema aplica política de retenção configurável aos dados de integração
- RF-10.2: Dados expirados são removidos automaticamente conforme a política do tenant
- RF-10.3: Admins podem acionar limpeza manual de dados expirados

### Non-Functional Requirements (8 total)

- RNF-01: **Isolamento de dados** — nenhum dado de um tenant acessado por outro sem permissão explícita
- RNF-02: **Segurança de credenciais** — client_id/secret nunca expostos em logs; armazenados no Secret Manager
- RNF-03: **Idempotência** — o sistema não integra o mesmo documento duas vezes com o mesmo resultado esperado
- RNF-04: **Auditabilidade** — todas as ações de admin e integrações rastreáveis com usuário, timestamp e contexto
- RNF-05: **Escalabilidade** — Firebase + Cloud Functions suporta múltiplos tenants e processamentos paralelos
- RNF-06: **Disponibilidade** — `[ASSUMPTION]` SLA não definido (recomenda-se 99,5%)
- RNF-07: **Tamanho máximo de XML** — 10MB por arquivo
- RNF-08: **Ambiente de homologação** — cada tenant opera independentemente em sandbox antes da produção

### Additional Requirements & Constraints

**Questões em aberto (podem impactar implementação):**
- QA-01: Modelo de cobrança indefinido (alto impacto em rastreabilidade)
- QA-02: SLA não definido (médio impacto em monitoramento)
- QA-03: Autoatendimento não planejado para v1 (alto impacto em escalabilidade)
- QA-04: Notificação proativa de falhas não especificada (médio impacto)
- QA-05: Requisitos de compliance/LGPD não mapeados (alto impacto em retenção de dados)

**Fora do escopo (v1):** NFC-e, MDF-e, outros modelos; self-service; outros sistemas além do Avalara; billing automatizado; dashboards gerenciais.

### PRD Completeness Assessment

O PRD está bem estruturado e cobre os domínios funcionais principais. Foram identificados 5 itens marcados como `[ASSUMPTION]` ou questões em aberto de alto impacto. O documento é adequado para validação de cobertura dos épicos, com ressalvas sobre as questões não resolvidas.

---

## Epic Coverage Validation

### Coverage Matrix (48 FRs)

| Grupo | FRs | Épico | Status |
|-------|-----|-------|--------|
| RF-01 — Autenticação | RF-01.1–1.5 (5 FRs) | Épico 1 | ✅ Coberto |
| RF-02 — Tenants | RF-02.1–2.3 (3 FRs) | Épico 1 | ✅ Coberto |
| RF-03 — Usuários | RF-03.1–3.3 (3 FRs) | Épico 1 | ✅ Coberto |
| RF-04 — Credenciais | RF-04.1–4.5 (5 FRs) | Épico 2 | ✅ Coberto |
| RF-05 — Upload/Validação | RF-05.1–5.6 (6 FRs) | Épico 3 | ✅ Coberto |
| RF-06.1 — Conversão | RF-06.1 (1 FR) | Épico 3 | ✅ Coberto |
| RF-06.2–6.6 — Pipeline/Overrides | RF-06.2–6.6 (5 FRs) | Épico 5 | ✅ Coberto |
| RF-07 — Versionamento | RF-07.1–7.6 (6 FRs) | Épico 5 | ✅ Coberto |
| RF-08 — Integração | RF-08.1–8.6 (6 FRs) | Épico 3 | ✅ Coberto |
| RF-09 — Logs/Auditoria | RF-09.1–9.5 (5 FRs) | Épico 4 | ✅ Coberto |
| RF-10 — Retenção | RF-10.1–10.3 (3 FRs) | Épico 6 | ✅ Coberto |

### Coverage Statistics

- Total PRD FRs: **48**
- FRs cobertos nos épicos: **48**
- Cobertura: **100%**
- FRs nos épicos sem correspondência no PRD: **0**

### Missing Requirements

Nenhum FR do PRD ficou sem cobertura nos épicos.

---

## UX Alignment Assessment

### UX Document Status

**Encontrado** — dois documentos complementares:
- `DESIGN.md` (tokens de cor, tipografia, componentes, layout)
- `EXPERIENCE.md` (IA, fluxos de interação, padrões de estado)

Ambos marcados como `status: final`, datados de 2026-06-08, com referência explícita ao PRD e à Arquitetura como fontes.

### UX ↔ PRD Alignment

| Item | Status | Observação |
|------|--------|-----------|
| Jornada JU-1 (Operador faz upload) | ✅ Alinhado | Fluxo 1 do EXPERIENCE.md espelha JU-1 do PRD fielmente |
| Jornada JU-2 (Admin faz onboarding) | ✅ Alinhado | Fluxo 2 do EXPERIENCE.md espelha JU-2 do PRD fielmente |
| RF-05.6 — confirmação de produção | ✅ Alinhado | Confirmation Dialog documentado em UX-DR4 e EXPERIENCE.md |
| RF-09.2 — filtros no painel de logs | ✅ Alinhado | LogsPage com filtros detalhados em UX-DR7 |
| Dashboard (UX-DR6) | ⚠️ Adição UX | Dashboard com contadores não é um RF explícito no PRD (apenas "painel de logs" em RF-09.2). Boa adição de UX — não é gap, mas não tem traceabilidade de RF. |
| Desktop-only (≥ 1024px) | ⚠️ Decisão implícita | EXPERIENCE.md declara "Desktop exclusivo" sem correspondência no PRD. PRD não menciona mobile — decisão aceitável mas não documentada como requisito. |

### UX ↔ Architecture Alignment

| Item | Status | Observação |
|------|--------|-----------|
| onSnapshot para tempo real (UX-DR2/7) | ✅ Alinhado | Arquitetura define `useIntegrationLogs.ts` com onSnapshot, latência ~1s |
| Tema dark/light com persistência (UX-DR1) | ✅ Alinhado | `saveUserPreferences()` no Firestore — padrão na arquitetura |
| Badge de ambiente sempre visível (UX-DR3) | ✅ Alinhado | Topbar e sidebar documentados na estrutura de componentes |
| Confirmação de produção (UX-DR4) | ✅ Alinhado | Arquitetura menciona dualidade sandbox/produção em todas as operações |
| Dashboard counters (UX-DR6) | ⚠️ Gap arquitetural | Arquitetura não especifica estratégia de agregação para os contadores (query Firestore, COUNT API, ou client-side). `DashboardPage.tsx` está na estrutura mas sem decisão sobre como calcular totais por status |
| Rotas de configurações (UX) vs componentes (Arquitetura) | ⚠️ Ambiguidade menor | UX define 4 rotas de configuração separadas (`/settings/credentials`, `/settings/fiscal-rules`, `/settings/tax-codes`, `/settings/retention`); Arquitetura lista `SettingsPage.tsx` para credenciais+retenção e `FiscalRulesPage.tsx` para regras+overrides. Epics resolvem isso corretamente nas histórias, mas a arquitetura é ambígua. |

### Warnings

- **W-UX-01:** Estratégia de agregação de contadores do Dashboard não documentada na arquitetura. Deve ser resolvida antes da implementação da História 3.6.
- **W-UX-02:** Decisão desktop-only deveria ser registrada como restrição explícita no PRD ou na Arquitetura para rastreabilidade.

---

## Epic Quality Review

### Validação de Valor para o Usuário (por épico)

| Épico | Título | Valor para Usuário | Independente? |
|-------|--------|-------------------|---------------|
| 1 | Fundação — Auth, Tenants e Usuários | ✅ Operadores fazem login e acessam seus tenants | ✅ Stand-alone |
| 2 | Configuração de Credenciais Avalara | ✅ Admins configuram credenciais de forma segura | ✅ Requer só Épico 1 |
| 3 | Upload, Validação e Integração | ✅ Core value — processar XMLs e integrar | ✅ Requer Épicos 1+2 |
| 4 | Monitoramento em Tempo Real e Auditoria | ✅ Operadores acompanham status em tempo real | ✅ Requer Épico 3 para ter logs |
| 5 | Configuração Fiscal — Regras e Tax Codes | ✅ Admins gerenciam regras por tenant | ✅ Requer Épico 1; 3 funciona sem ele (com overrides vazios) |
| 6 | Retenção e Ciclo de Vida | ✅ Admins controlam retenção de dados | ✅ Requer Épico 3 para ter dados |

**Nenhum épico puramente técnico identificado.**

### Checklist de Conformidade por Épico

| Critério | E1 | E2 | E3 | E4 | E5 | E6 |
|----------|----|----|----|----|----|----|
| Entrega valor ao usuário | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Funciona independentemente | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Histórias bem dimensionadas | ✅ | ✅ | ✅ | ⚠️ | ⚠️ | ✅ |
| Sem dependências futuras | ✅ | ✅ | ⚠️ | ✅ | ✅ | ✅ |
| Critérios de aceite em BDD | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Traceabilidade com FRs | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

### 🔴 Violações Críticas

Nenhuma violação crítica identificada.

### 🟠 Problemas Maiores

**ISSUE-01 — Persona de desenvolvedor em Histórias 4.1 e 5.1**

As histórias 4.1 e 5.1 usam "Como desenvolvedor implementando a camada de dados..." como persona — violando o padrão de user story orientado ao usuário final.

- **História 4.1:** "Como desenvolvedor implementando a camada de dados do frontend, Quero um hook dedicado..."
- **História 5.1:** "Como desenvolvedor implementando a camada de dados do backend, Quero que os tipos TypeScript..."

**Impacto:** Não bloqueia implementação, mas gera confusão sobre quem é o beneficiário e dificulta validação de aceite com stakeholders não-técnicos.

**Recomendação:** Reformular como histórias técnicas habilitadoras com persona de admin/operador, ou manter explicitamente como "histórias técnicas de fundação" com nota contextual.

---

**ISSUE-02 — Dependência futura: `mappingRuleVersion` na História 3.1**

A História 3.1 define o schema do log com campo `mappingRuleVersion: string` (obrigatório), mas `FiscalRulesService.getActiveVersion()` — único mecanismo para obter este valor — só é implementado na História 5.2.

**Consequência direta:** O desenvolvedor que implementar História 3.1 precisará ou:
- Hardcodar um valor placeholder para `mappingRuleVersion` (ex: `'v1'`)
- Ou deixar o campo nullable temporariamente (violando o schema definido)

**Recomendação:** A História 3.1 deve explicitar que `mappingRuleVersion` será preenchido com valor hardcoded `'default'` até a implementação de 5.2, com refactor planejado. Ou mover RF-07.4 (registro da versão de regra) para o escopo do Épico 5 e tornar o campo opcional no Épico 3.

### 🟡 Preocupações Menores

**ISSUE-03 — Estratégia de contadores do Dashboard não especificada (História 3.6)**

A História 3.6 define que o Dashboard exibe "contadores agrupados por status de integração", mas não especifica como esses contadores são computados. Opções possíveis: (a) Firestore COUNT aggregation API, (b) client-side count via onSnapshot, (c) documentos de contador mantidos por `stateManager`. Cada opção tem implicações de custo, performance e complexidade diferentes.

**Recomendação:** Adicionar AC explícito na História 3.6 definindo a estratégia de agregação antes de implementar.

---

**ISSUE-04 — Mecanismo de registro de plugins do pipeline indefinido (RF-06.2/6.3)**

A História 5.3 e a Arquitetura reconhecem explicitamente: "o mecanismo de registro de plugins (code-side vs Firestore) não está definido". RF-06.3 (plugins ativados/desativados/ordenados por admins) depende desta decisão.

**Recomendação:** Definir o mecanismo antes de iniciar a implementação da História 5.3. Proposta: plugins registrados no código (code-side) com configuração de ativação/ordem no Firestore — melhor equilíbrio entre flexibilidade e rastreabilidade.

---

**ISSUE-05 — `expiresAt` hardcoded na História 3.1 com refactor prometido em 6.1**

A História 3.1 documenta explicitamente: "`expiresAt` é calculado como `now + 90 dias` (padrão hardcoded nesta história — a história 6.1 tornará este valor configurável por tenant)". É uma dependência futura reconhecida.

**Impacto:** Baixo — a refatoração é simples e está explicitamente documentada. Documentos criados com o valor hardcoded continuarão corretos após 6.1 (TTL permanece válido).

**Recomendação:** Aceitável como está. Garantir que a ordem de implementação mantenha 6.1 antes do deploy em produção.

---

## Summary and Recommendations

### Overall Readiness Status

## ⚠️ NEEDS WORK

O planejamento está sólido e a cobertura é completa (48/48 FRs, 100%). Nenhuma violação crítica foi encontrada. Dois problemas maiores e três preocupações menores devem ser resolvidos — especialmente o ISSUE-02 — antes de iniciar a implementação do Épico 3, pois causará ambiguidade real para o desenvolvedor.

---

### Issues Summary

| # | Severidade | Issue | Épico/História Afetada |
|---|-----------|-------|----------------------|
| 01 | 🟠 Maior | Persona de desenvolvedor em lugar de usuário | H-4.1, H-5.1 |
| 02 | 🟠 Maior | `mappingRuleVersion` precisa de FiscalRulesService (Épico 5) mas é criado no Épico 3 | H-3.1 ← H-5.2 |
| 03 | 🟡 Menor | Estratégia de agregação dos contadores do Dashboard não definida | H-3.6, Arquitetura |
| 04 | 🟡 Menor | Mecanismo de registro de plugins do pipeline indefinido (code vs Firestore) | H-5.3, Arquitetura |
| 05 | 🟡 Menor | `expiresAt` hardcoded na H-3.1 — refactor reconhecido para H-6.1 | H-3.1 ← H-6.1 |
| W1 | ⚠️ Aviso | Dashboard desktop-only não documentado como restrição explícita no PRD/Arquitetura | EXPERIENCE.md |
| W2 | ⚠️ Aviso | Questões abertas de alto impacto no PRD sem resolução (QA-01, QA-03, QA-05) | PRD global |

---

### Critical Issues Requiring Immediate Action

#### Ação 1 (ANTES de implementar o Épico 3): Resolver ISSUE-02

Definir como `mappingRuleVersion` será populado na História 3.1 sem depender do FiscalRulesService que ainda não existe.

**Solução recomendada:** Tornar o campo explicitamente nullable (`mappingRuleVersion: string | null`) na H-3.1 e adicionar AC: "Quando FiscalRulesService ainda não estiver disponível, o campo é definido como `null`". A H-5.2 passa a preencher o campo retroativamente (ou a partir do momento da ativação de uma regra). Isso é honesto sobre o estado inicial sem criar uma dependência técnica circular.

#### Ação 2 (ANTES de implementar H-3.6): Resolver ISSUE-03

Adicionar AC explícito na H-3.6 definindo a estratégia de agregação dos contadores. **Recomendação:** usar Firestore COUNT aggregation queries (disponível no SDK v9+, já em uso no projeto) — não requer documentos de contador extras e é escalável para o volume esperado.

---

### Recommended Next Steps

1. **Agora (antes de criar as histórias de implementação):**
   - Corrigir H-3.1: tornar `mappingRuleVersion` nullable e documentar o contrato com H-5.2
   - Adicionar AC de agregação na H-3.6 (Firestore COUNT ou client-side com justificativa)
   - Decidir o mecanismo de registro de plugins em `mappingPipelineManager.ts` (ISSUE-04)

2. **Durante o kickoff do Épico 4:**
   - Reformular H-4.1 com persona de operador: "Como operador, quero que a interface reflita automaticamente mudanças de status sem precisar recarregar a página" — os ACs permanecem os mesmos

3. **Durante o kickoff do Épico 5:**
   - Reformular H-5.1 com persona de admin: "Como admin, quero que o sistema mantenha versões separadas de regras fiscais por modelo para que eu possa ativar, deprecar e fazer rollback com segurança" — os ACs permanecem os mesmos

4. **Antes do deploy em produção do Épico 3:**
   - Configurar TTL policy no Firebase Console para o campo `expiresAt` nas coleções `integrationLogs` e `auditLogs` (pré-requisito documentado na H-6.1 e na Arquitetura)

5. **Questões de produto a resolver com William antes da comercialização:**
   - QA-01: Modelo de cobrança (impacta rastreabilidade de volume por tenant)
   - QA-03: Autoatendimento de onboarding (impacta escalabilidade)
   - QA-05: Compliance/LGPD (impacta política de retenção e localização de dados)

---

### Strengths Identified

- **Arquitetura excepcionalmente bem documentada** — anti-patterns com exemplos de código TypeScript, sequência obrigatória de callables, fronteiras de módulo claras
- **Multi-tenancy como invariante arquitetural** — impossível implementar ignorando isolamento dado os helpers obrigatórios (`tenantCollection`, `requireTenantAccess`)
- **Máquina de estados com audit trail automático** — previne inconsistências de status sem depender de disciplina do desenvolvedor
- **Épicos bem sequenciados** — a ordem Épico 1 → 2 → 3 → 4 → 5 → 6 reflete dependências reais e entrega valor incremental a cada etapa
- **UX completa e alinhada** — 20 UX-DRs mapeados em histórias concretas, todos com ACs verificáveis e rastreabilidade para o PRD

---

### Final Note

Esta avaliação identificou **7 issues** em 2 categorias de severidade. Nenhuma viola estruturalmente o planejamento — o projeto está bem fundamentado e pode avançar para implementação após a resolução dos 2 problemas maiores. Os problemas menores podem ser tratados no início de cada épico afetado sem bloquear o progresso geral.

**Assessor:** Claude Sonnet 4.6 via BMad Check Implementation Readiness
**Data:** 2026-06-08
**Artefatos avaliados:** PRD (48 FRs), Arquitetura, Épicos (6 épicos / 18 histórias), UX Design (DESIGN.md + EXPERIENCE.md)
