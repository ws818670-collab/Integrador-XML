---
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
inputDocuments:
  - _bmad-output/planning-artifacts/prd-integrador-xml-001/prd.md
  - _bmad-output/project-context.md
workflowType: 'architecture'
lastStep: 8
status: 'complete'
completedAt: '2026-06-08'
project_name: 'Integrador-XML'
user_name: 'Blissful-adoring-lamport'
date: '2026-06-08'
---

# Architecture Decision Document

_This document builds collaboratively through step-by-step discovery. Sections are appended as we work through each architectural decision together._

## Project Context Analysis

### Requirements Overview

**Functional Requirements:**

O sistema possui 10 grupos de requisitos funcionais distribuídos em três camadas:

- **Camada de acesso e configuração (RF-01 a RF-04):** autenticação Firebase com custom claims (admin/operador), gestão de tenants exclusivamente pelo time interno, controle de usuários com grupos de acesso, e gerenciamento seguro de credenciais Avalara por ambiente (sandbox/produção) via Secret Manager com ciclo de vida OAuth automático.

- **Camada de processamento (RF-05 a RF-08):** pipeline de upload→validação (10MB, estrutura)→conversão XML→JSON via plugins configuráveis por modelo (55/57) com tax code overrides por tenant→envio ao Avalara→polling assíncrono com máquina de estados. Idempotência por hash garante não-duplicidade.

- **Camada de observabilidade e ciclo de vida (RF-09 a RF-10):** logs por tenant segregados, auditoria de ações administrativas, versionamento de regras fiscais com rollback, e política de retenção configurável com limpeza automática e manual.

**Non-Functional Requirements:**

| NFR | Impacto Arquitetural |
|---|---|
| RNF-01 — Isolamento multi-tenant | Todas as queries, paths e funções devem ser scoped por `tenantId` |
| RNF-02 — Segurança de credenciais | `clientSecret` nunca no Firestore — apenas Google Secret Manager |
| RNF-03 — Idempotência | Deduplicação por hash antes de qualquer processamento |
| RNF-04 — Auditabilidade | `AuditLogger` obrigatório em todas as transições de estado e ações admin |
| RNF-05 — Escalabilidade | Firebase Functions stateless + Cloud Tasks para jobs longos |
| RNF-07 — Tamanho máximo XML | Validação de 10MB antes de qualquer parsing |
| RNF-08 — Ambientes independentes | Sandbox e produção são contextos completamente isolados por tenant |

**Scale & Complexity:**

- Primary domain: Full-stack SaaS serverless (React SPA + Firebase Functions + Avalara API)
- Complexity level: **High**
- Estimated architectural components: 8 domínios funcionais (Auth, Tenants, Users, Credentials, Processing Pipeline, Mapping Rules, Integration, Observability)

### Technical Constraints & Dependencies

- **Firebase ecosystem obrigatório:** Firestore como banco principal, Cloud Storage para XMLs/JSONs, Cloud Functions como runtime serverless (Node.js 22, timeout 2min), Firebase Hosting para SPA.
- **Google Cloud Tasks:** requisito para polling assíncrono — Cloud Functions não suportam jobs longos.
- **Google Secret Manager:** requisito de segurança para `clientSecret` Avalara.
- **Avalara Tax Compliance API:** integração externa com dois ambientes (sandbox/produção) e autenticação OAuth 2.0 com token de curta duração.
- **TypeScript strict mode:** backend em CommonJS (ES2020 target), frontend em ESM (Vite/React 19).

### Cross-Cutting Concerns Identified

1. **Isolamento de tenant** — presente em 100% das operações (paths Firestore, Storage, funções callable)
2. **Autenticação e autorização** — verificação de `request.auth` + `requireTenantAccess()` em toda callable
3. **Máquina de estados** — toda transição de integração passa por `StateManager` + `AuditLogger`
4. **Idempotência** — `IdempotencyManager.checkIdempotency()` antes de qualquer processamento de XML
5. **Dualidade de ambientes** — sandbox vs produção como dimensão em todas as operações de credencial e integração
6. **Processamento assíncrono** — Cloud Tasks como backbone do polling, sem bloqueio de função callable
7. **Auditoria** — log de todas as ações admin e transições de estado com usuário e timestamp

## Starter Template Evaluation

### Primary Technology Domain

Full-stack SaaS serverless — Firebase ecosystem como plataforma principal, com React SPA no frontend e Cloud Functions no backend.

### Starter Options Considered

Projeto brownfield com stack estabelecida. Não há avaliação de alternativas — a fundação está consolidada em produção.

### Selected Foundation: Firebase + React + Vite (existente)

**Rationale:**
Stack já estabelecida, em produção e documentada no `project-context.md`. Toda nova implementação deve seguir os padrões existentes sem substituir ou divergir da fundação.

**Initialization Command:**

```bash
# Projeto já inicializado. Para setup local:
npm install           # instala workspaces (functions + hosting)
npm run dev           # frontend + emulador em paralelo (concurrently)
npm run serve         # apenas emulador de Functions
```

**Architectural Decisions Established:**

**Language & Runtime:**
- TypeScript strict em ambas as camadas; backend CommonJS (esModuleInterop), frontend ESM (Vite)
- `noImplicitAny: false` no backend — tipagem explícita recomendada mas tolerada

**Styling Solution:**
- Tailwind CSS 4.1.18 com arquivo CSS por feature em `hosting/src/styles/`
- CSS global importado em `App.tsx`

**Build Tooling:**
- Frontend: Vite 7.2.x com build ESM
- Backend: `tsc` para CommonJS + predeploy automático no `firebase.json`
- `npm run build` na raiz compila functions + hosting em paralelo

**Testing Framework:**
- Sem testes automatizados (sem jest/vitest) — validação manual via emulador
- `FUNCTIONS_EMULATOR=true` ativa mock mode para credenciais de teste

**Code Organization:**
- Backend: `functions/src/callables/` (um arquivo por callable), `functions/src/services/` (classes PascalCase)
- Frontend: `components/` | `pages/` | `hooks/` | `services/` | `context/` | `types/` | `utils/` | `styles/`

**Development Experience:**
- `npm run lint` antes de commitar; `npm run format` para formatação
- Deploy direto via `npm run deploy:prod` (sem CI/CD intermediário)
- Commits seguem Conventional Commits: `feat:`, `fix:`, `perf:`, `refactor:`, `chore:`

## Core Architectural Decisions

### Decision Priority Analysis

**Decisões Críticas (bloqueiam implementação):**
- Schema de versionamento de regras fiscais (RF-07)
- Schema de tax code overrides por tenant (RF-06.4/RF-06.5)
- Estratégia de atualizações em tempo real no frontend (RF-09.2)
- Implementação de retenção de dados (RF-10)

**Decisões Importantes (moldam a arquitetura):**
- Todas as decisões já estabelecidas no project-context.md (multi-tenancy, auth, state machine, idempotência, Cloud Tasks)

**Decisões Diferidas (pós-v1):**
- Notificação proativa de falhas (email/webhook) — M-05 do PRD. Decisão consciente: operador acompanha o painel ativamente. Reavaliar antes da comercialização em escala.

---

### Data Architecture

**Banco de dados principal:** Firestore
- Todos os paths scoped por `tenantId` via `tenantCollection()` / `tenantDoc()`
- Path padrão: `/tenants/{tenantId}/{collection}/{docId}`
- Limite de batch: 500 operações — usar chunks em operações em massa

**Cloud Storage:** XMLs e JSONs enviados
- Path: `{tenantId}/nfe-{modelo}/` | JSONs: `{tenantId}/nfe-{modelo}/json-enviados/`
- Nunca criar path sem `tenantId`

**Schema — Versionamento de Regras Fiscais (RF-07):**
```
/tenants/{tenantId}/rules/{model}/versions/{versionId}
  - model: '55' | '57'
  - version: string
  - active: boolean
  - deprecated: boolean
  - appliedCount: number
  - createdAt: Timestamp
  - deprecatedAt?: Timestamp
  - rollbackReason?: string
```
Apenas uma versão `active: true` por `{model}` por tenant. Rollback = desativar versão atual + ativar versão anterior + registrar motivo.

**Schema — Tax Code Overrides (RF-06.4/RF-06.5):**
```
/tenants/{tenantId}/taxCodeOverrides/{originalCode}
  - originalCode: string  (document ID)
  - customCode: string
  - description?: string
  - updatedAt: Timestamp
  - updatedBy: string (uid)
```
Carga em lote via Excel usa batch de 500 operações. Suporta tenants com volumes elevados de overrides.

**Retenção de dados (RF-10):**
- Campo `expiresAt: Timestamp` em documentos de log e integração
- Firestore TTL nativo configurado no campo `expiresAt` — deleção automática sem scheduler externo
- Admins podem acionar limpeza manual deletando documentos com `expiresAt < now()`
- Política de retenção configurável por tenant: valor `retentionDays` em `/tenants/{tenantId}/config`

---

### Authentication & Security

- **Autenticação:** Firebase Auth com custom claims (`role: 'admin'`)
- **Autorização em callables:** `requireTenantAccess(tenantId, request.auth)` obrigatório antes de qualquer operação
- **Credenciais Avalara:** `clientId` em `/tenants/{id}/credentials/{env}` no Firestore; `clientSecret` exclusivamente no Google Secret Manager
- **Acesso completo às credenciais:** `getCompleteCredentials(tenantId, environment)` — nunca montar credentials manualmente
- **Token OAuth Avalara:** cacheado no Firestore por 24h via `AvalaraTokenManager` — não autenticar diretamente
- **Regra de ouro:** `clientSecret` nunca em logs, respostas de API ou Firestore

---

### API & Communication Patterns

- **Padrão de API:** Firebase callable functions (`functions.https.onCall`) — sem REST/GraphQL exposto publicamente
- **Erros:** `functions.https.HttpsError` exclusivamente — nunca `Error` puro
- **Rate limiting:** 1000 req/h (process/upload), 200 req/h (reprocess) — gerenciado na camada de integração
- **Comunicação frontend→backend:** callable functions via Firebase client SDK
- **Atualizações em tempo real (RF-09.2):** Firestore `onSnapshot` — listener direto na coleção de logs do tenant. Latência ~1s, sem polling HTTP adicional. Frontend usa Firebase client SDK já disponível.

---

### Frontend Architecture

- **Estado global:** `GlobalAppState` via `AppContext`; acesso exclusivo por `useAppContext()` ou hooks derivados
- **Atualizações de estado:** sempre com spread do estado anterior — `setState(prev => ({ ...prev, ... }))`
- **Actions:** memoizadas com `useCallback`
- **Logs em tempo real:** Firestore `onSnapshot` listener na coleção de logs do tenant ativo
- **Roteamento:** React Router DOM 7 com `<BrowserRouter>` na raiz (App.tsx)
- **Preferências do usuário:** persistidas no Firestore via `saveUserPreferences()` a cada mudança
- **Componentes:** sem `React.FC` — funções normais com tipagem explícita de props

---

### Infrastructure & Deployment

- **Hosting:** Firebase Hosting (SPA com rewrite catch-all `/index.html`)
- **Funções:** Firebase Functions (Node.js 22, timeout 2min, stateless)
- **Async jobs:** Google Cloud Tasks via `TaskQueueManager.enqueuePollingTask()` — polling longo nunca síncrono
- **Ambientes:** QA (`integrador-xml-qa`) e Produção (`integrador-xml`) — isolados por projeto Firebase
- **Deploy:** manual via `npm run deploy:prod` (predeploy build automático via `firebase.json`) — sem CI/CD
- **Monitoramento:** nenhum instrumento definido (QA-02 do PRD em aberto) — diferido

---

### Decision Impact Analysis

**Sequência de implementação sugerida pelas decisões:**
1. Definir schema e criar helpers para rules versioning antes de implementar RF-07
2. Criar helpers de tax code overrides (batch load) antes de RF-06.4
3. Configurar campo `expiresAt` e TTL policy antes de qualquer implementação de RF-10
4. Implementar Firestore `onSnapshot` no contexto de logs antes de qualquer UI de acompanhamento

**Dependências entre decisões:**
- `onSnapshot` depende da estrutura do documento de log (RF-09.1) estar definida
- TTL policy no Firestore deve ser configurada no console antes do deploy de RF-10
- Tax code overrides devem ser carregados antes do pipeline de mapeamento poder aplicá-los (RF-06.2)

## Implementation Patterns & Consistency Rules

### Critical Conflict Points Identified

6 áreas onde agentes podem tomar decisões diferentes sem um padrão definido:
1. Nomenclatura de coleções e campos no Firestore
2. Estrutura de resposta de callables
3. Schema de documentos de log de integração
4. Padrão de loading/error states no frontend
5. Extensão do pipeline de mapeamento
6. Fluxo de auditoria em novas operações admin

---

### Naming Patterns

**Firestore — Coleções e Documentos:**
- Coleções: `camelCase` — ex: `taxCodeOverrides`, `integrationLogs`, `mappingRules`
- IDs de documento: sempre `camelCase` ou gerado pelo Firestore (`doc().id`) — nunca snake_case
- Campos de timestamp: `createdAt`, `updatedAt`, `processedAt`, `expiresAt` — sempre `Timestamp` do Firestore Admin SDK, nunca `new Date()` no mesmo documento que já usa `Timestamp`
- Campos de status: sempre `status` (não `state`, não `statusCode`)
- Campos de ambiente: sempre `environment: 'sandbox' | 'production'` (não `env`, não `mode`)
- Campos de modelo fiscal: sempre `model: '55' | '57'` (não `tipo`, não `modelNumber`)

**Backend — Arquivos e Classes:**
- Um callable por arquivo em `functions/src/callables/` — nome do arquivo = nome da função exportada (ex: `processXMLDirect.ts`)
- Services: PascalCase em `functions/src/services/` (ex: `FiscalRulesService.ts`)
- Interfaces de domínio: prefixo `I` não usado — tipagem direta (ex: `TenantConfig`, não `ITenantConfig`)

**Frontend — Componentes e Hooks:**
- Componentes: PascalCase em `components/` ou `pages/` (ex: `FiscalRulesPanel.tsx`)
- Hooks customizados: prefixo `use` obrigatório (ex: `useFiscalRules.ts`)
- CSS por feature: `styles/{featureName}.css` (ex: `styles/fiscal-rules.css`)

---

### Structure Patterns

**Nova Callable Function — sequência obrigatória:**
```typescript
// functions/src/callables/novaFuncao.ts
export const novaFuncao = functions.https.onCall(async (data, context) => {
  // 1. Verificar auth
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', '...')
  // 2. Verificar acesso ao tenant
  await requireTenantAccess(data.tenantId, context.auth)
  // 3. Lógica de negócio
  // 4. Registrar auditoria (se ação admin)
  await AuditLogger.logAdminAction(...)
  // 5. Retornar resultado
  return { success: true, ... }
})
```

**Novo Serviço de Backend:**
- Classe em `functions/src/services/`
- Construtor recebe dependências como parâmetros (não importar `db` globalmente dentro de métodos)
- Erros internos sempre convertidos para `functions.https.HttpsError` antes de propagar para o caller

---

### Format Patterns

**Schema — Documento de Log de Integração:**
```typescript
// /tenants/{tenantId}/integrationLogs/{logId}
{
  id: string,                          // = document ID
  tenantId: string,
  model: '55' | '57',
  environment: 'sandbox' | 'production',
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'confirmed' | 'rejected' | 'FAILED',
  xmlHash: string,                     // SHA-256 do conteúdo XML
  xmlFileName: string,
  xmlStoragePath: string,
  jsonStoragePath?: string,
  avalaraDocumentId?: string,
  mappingRuleVersion: string,
  uploadedBy: string,                  // uid do usuário
  createdAt: Timestamp,
  updatedAt: Timestamp,
  processedAt?: Timestamp,
  expiresAt: Timestamp,                // para TTL nativo
  errorMessage?: string,
  retryCount: number,                  // default 0
}
```

**Resposta de Callable — formato padrão:**
```typescript
// Sucesso — retornar objeto direto (sem wrapper)
return { logId: '...', status: 'PENDING' }

// Erro — sempre HttpsError (nunca throw Error puro)
throw new functions.https.HttpsError('invalid-argument', 'Mensagem clara para o usuário')
```

**Erros — separação usuário vs internal:**
- Mensagem no `HttpsError`: clara e orientada ao usuário (em português)
- Detalhe técnico: `console.error(...)` no backend apenas — nunca expor stack trace ao cliente

---

### Communication Patterns

**onSnapshot — estrutura de listener no frontend:**
```typescript
// Sempre no hook customizado do feature (ex: useIntegrationLogs.ts)
// Nunca diretamente em componente
const unsubscribe = onSnapshot(
  tenantLogsQuery,
  (snapshot) => {
    // atualizar estado via useAppContext() com spread do estado anterior
    setState(prev => ({ ...prev, logs: snapshot.docs.map(d => d.data()) }))
  },
  (error) => {
    // propagar erro para o estado global de erro
  }
)
// cleanup no useEffect return
```

**Loading States no GlobalAppState — convenção de nomenclatura:**
- Formato: `is{Feature}Loading: boolean` (ex: `isLogsLoading`, `isUploadLoading`)
- Formato de erro: `{feature}Error: string | null` (ex: `logsError`, `uploadError`)
- Nunca criar loading state local em componente se o dado é compartilhado entre componentes

**Ações admin — log de auditoria obrigatório:**
Toda callable que executa ação administrativa (criar tenant, alterar credencial, vincular usuário) DEVE chamar `AuditLogger.logAdminAction()` com: `{ action, tenantId, performedBy: uid, before?, after?, timestamp }`.

---

### Process Patterns

**Pipeline de Mapeamento — extensão (novo modelo fiscal):**
1. Criar `convert{Modelo}()` em `functions/src/services/mappingService.ts`
2. Registrar no `MappingPipelineManager` com o código do modelo
3. Criar versão inicial de regra em `/tenants/{id}/rules/{model}/versions/v1`
4. Nunca chamar `convert*()` diretamente de callable — sempre via pipeline manager

**Idempotência — padrão para novos fluxos de processamento:**
```typescript
// Sempre antes de qualquer processamento
const existing = await IdempotencyManager.checkIdempotency(tenantId, xmlHash, model)
if (existing) return existing // retornar resultado anterior sem reprocessar
```

**Transição de Estado — padrão obrigatório:**
```typescript
// Nunca: await tenantDoc(tenantId, 'integrationLogs', logId).update({ status: 'SENT' })
// Sempre:
await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'SENT')
await AuditLogger.logStateTransition(tenantId, logId, 'PROCESSING', 'SENT', context)
```

---

### Enforcement Guidelines

**Todo agente de IA DEVE:**
- Usar `tenantCollection()` / `tenantDoc()` — nunca construir path Firestore manualmente
- Chamar `requireTenantAccess()` como primeira operação em toda callable
- Usar `StateManager.transitionState()` para qualquer mudança de `status` em log de integração
- Colocar `expiresAt` em todo documento de log criado (calcular com base em `retentionDays` do tenant)
- Verificar `request.auth` antes de qualquer operação e lançar `unauthenticated` se ausente
- Usar `AvalaraTokenManager` — nunca autenticar diretamente no Avalara
- Usar `IdempotencyManager.checkIdempotency()` antes de processar qualquer XML

**Anti-Patterns — nunca fazer:**
```typescript
// ❌ Path manual
db.collection(`tenants/${tenantId}/logs`)

// ❌ clientSecret no Firestore
await tenantDoc(tenantId, 'credentials', env).set({ clientSecret: '...' })

// ❌ Status direto no Firestore
await logRef.update({ status: 'SENT' })

// ❌ Error puro em callable
throw new Error('algo deu errado')

// ❌ Autenticação direta no Avalara
await axios.post('/oauth/token', { clientId, clientSecret })

// ❌ React.FC
const MeuComponente: React.FC<Props> = ({ foo }) => ...
```

## Project Structure & Boundaries

### Complete Project Directory Structure

```
Integrador-XML/                          # workspace root
├── package.json                         # npm workspaces (functions + hosting)
├── firebase.json                        # deploy config + predeploy hooks
├── .firebaserc                          # projeto QA e produção
├── scripts/
│   └── clear-integration-logs.js        # limpeza manual de logs (RF-10.3)
├── functions/                           # backend (Node.js 22 / CommonJS)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                     # exporta todas as callables
│       ├── callables/                   # um arquivo por callable
│       │   ├── processXMLDirect.ts      # RF-08 — processa XML e inicia integração
│       │   ├── uploadXML.ts             # RF-05 — upload + validação
│       │   ├── reprocessXML.ts          # RF-08.5 — reprocessamento manual
│       │   ├── pollIntegrationStatus.ts # RF-08.2 — worker de polling (Cloud Tasks)
│       │   ├── createTenant.ts          # RF-02 — admin
│       │   ├── updateTenant.ts          # RF-02 — admin
│       │   ├── createUser.ts            # RF-03 — admin
│       │   ├── updateUserAccess.ts      # RF-03 — admin (grupos/clientIds)
│       │   ├── saveCredentials.ts       # RF-04 — admin (clientId + clientSecret)
│       │   ├── getCredentials.ts        # RF-04 — leitura de clientId
│       │   ├── manageFiscalRules.ts     # RF-07 — CRUD versões de regras [NOVO]
│       │   ├── manageTaxCodeOverrides.ts# RF-06.4/6.5 — overrides por tenant [NOVO]
│       │   ├── setRetentionPolicy.ts    # RF-10.1 — política por tenant [NOVO]
│       │   └── triggerManualCleanup.ts  # RF-10.3 — limpeza manual admin [NOVO]
│       ├── services/
│       │   ├── avalaraService.ts        # RF-08 — envio ao Avalara
│       │   ├── avalaraTokenManager.ts   # RF-04.4 — cache OAuth 24h no Firestore
│       │   ├── mappingService.ts        # RF-06 — convertNFe55(), convertCTe57()
│       │   ├── mappingPipelineManager.ts# RF-06.2/6.3 — orquestra plugins por modelo
│       │   ├── tenantTaxCodeService.ts  # RF-06.4 — tax code overrides
│       │   ├── fiscalRulesService.ts    # RF-07 — versões de regras [NOVO]
│       │   ├── retentionService.ts      # RF-10 — cálculo de expiresAt [NOVO]
│       │   ├── stateManager.ts          # RF-08 — máquina de estados
│       │   ├── auditLogger.ts           # RNF-04 — log de auditoria
│       │   ├── idempotencyManager.ts    # RF-08.4 — deduplicação por hash
│       │   ├── taskQueueManager.ts      # RF-08.6 — Cloud Tasks
│       │   ├── xmlValidator.ts          # RF-05.2/5.3 — validateQuick() + validate()
│       │   ├── tenantService.ts         # RF-02 — CRUD tenants
│       │   ├── userService.ts           # RF-03 — CRUD usuários e grupos
│       │   └── credentialsService.ts    # RF-04 — gerencia credenciais Avalara
│       ├── utils/
│       │   ├── tenantHelpers.ts         # tenantCollection(), tenantDoc()
│       │   ├── accessControl.ts         # requireTenantAccess()
│       │   └── secretManager.ts         # getCompleteCredentials()
│       └── types/
│           ├── tenant.ts
│           ├── integration.ts           # IntegrationLog, IntegrationStatus
│           ├── fiscalRules.ts           # FiscalRuleVersion [NOVO]
│           └── taxCodeOverride.ts       # TaxCodeOverride [NOVO]
└── hosting/                             # frontend (React 19 / ESM / Vite)
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── eslint.config.js
    ├── index.html
    └── src/
        ├── App.tsx                      # BrowserRouter + CSS global
        ├── AppContent.tsx               # roteamento de páginas
        ├── index.css                    # estilos globais base
        ├── assets/
        │   ├── home-fiscal-visual.svg
        │   └── home-process-flow.svg
        ├── components/                  # UI reutilizável
        │   ├── AppLayout.tsx
        │   ├── NavBar.tsx
        │   ├── Sidebar.tsx
        │   ├── Login.tsx
        │   ├── XMLUploadPanel.tsx       # RF-05 — upload com seleção de ambiente
        │   ├── LogsPanel.tsx            # RF-09 — painel de logs com onSnapshot
        │   ├── LogsList.tsx
        │   ├── LogDetail.tsx
        │   ├── DetailedLogsPanel.tsx
        │   ├── ProcessingOverlay.tsx
        │   ├── TenantCredentialsForm.tsx # RF-04 — form de credenciais [NOVO]
        │   ├── FiscalRulesPanel.tsx      # RF-07 — gerenciar versões [NOVO]
        │   └── TaxCodeOverridesPanel.tsx # RF-06.4 — overrides por tenant [NOVO]
        ├── pages/
        │   ├── DashboardPage.tsx
        │   ├── LogsPage.tsx             # RF-09 — logs com filtros
        │   ├── SettingsPage.tsx         # RF-04/RF-10 — credenciais + retenção
        │   ├── AdminPage.tsx            # RF-02/RF-03 — tenants e usuários
        │   └── FiscalRulesPage.tsx      # RF-06/RF-07 — regras e overrides [NOVO]
        ├── hooks/
        │   ├── useIntegrationLogs.ts    # RF-09 — onSnapshot listener [NOVO]
        │   ├── useFiscalRules.ts        # RF-07 — versões de regras [NOVO]
        │   └── useTaxCodeOverrides.ts   # RF-06.4 — overrides [NOVO]
        ├── services/
        │   ├── authService.ts           # RF-01 — Firebase Auth
        │   ├── xmlService.ts            # RF-05/RF-08 — upload e reprocessamento
        │   ├── fiscalRulesService.ts    # RF-07 — callable wrapper [NOVO]
        │   ├── taxCodeOverridesService.ts # RF-06.4 — callable wrapper [NOVO]
        │   └── adminService.ts          # RF-02/RF-03/RF-04 — callable wrappers [NOVO]
        ├── context/
        │   ├── AppProvider.tsx          # GlobalAppState + ações
        │   ├── useAppHooks.ts
        │   └── index.ts                 # barrel export
        ├── types/
        │   ├── auth.ts
        │   ├── integrationLog.ts        # IntegrationLog, IntegrationStatus [NOVO]
        │   └── fiscalRules.ts           # FiscalRuleVersion [NOVO]
        ├── styles/
        │   ├── login.css
        │   ├── sidebar.css
        │   ├── progress-bar.css
        │   ├── dashboard-page.css
        │   ├── settings-page.css
        │   ├── experience.css
        │   ├── fiscal-rules.css         # [NOVO]
        │   └── admin-page.css           # [NOVO]
        └── utils/
```

---

### Architectural Boundaries

**Fronteira de API (callable → serviço):**
- Todas as chamadas externas entram exclusivamente via `functions/src/callables/`
- Callables nunca contêm lógica de negócio — delegam para `services/`
- `utils/accessControl.ts` é o portão de segurança: toda callable chama `requireTenantAccess()` antes de qualquer serviço

**Fronteira de dados (multi-tenant):**
- `utils/tenantHelpers.ts` é o único local onde paths Firestore são construídos
- `utils/secretManager.ts` é o único acesso ao Secret Manager
- `services/avalaraTokenManager.ts` é a única fonte de tokens Avalara

**Fronteira de estado (frontend):**
- `context/AppProvider.tsx` é o único lugar onde `GlobalAppState` é mutado
- Componentes nunca chamam callables diretamente — sempre via hooks ou services
- `hooks/` contém toda lógica de `onSnapshot` e estado de loading/erro

**Fronteira de integração (pipeline):**
- `services/mappingPipelineManager.ts` é o único orquestrador do pipeline de conversão
- `services/stateManager.ts` é o único responsável por transições de status
- `services/auditLogger.ts` é chamado após toda transição de estado e ação admin

---

### Requirements to Structure Mapping

| Requisito | Backend | Frontend |
|---|---|---|
| RF-01 — Auth | `utils/accessControl.ts` | `services/authService.ts`, `components/Login.tsx` |
| RF-02 — Tenants | `callables/createTenant.ts`, `services/tenantService.ts` | `pages/AdminPage.tsx` |
| RF-03 — Usuários | `callables/createUser.ts`, `services/userService.ts` | `pages/AdminPage.tsx` |
| RF-04 — Credenciais | `callables/saveCredentials.ts`, `services/credentialsService.ts` | `components/TenantCredentialsForm.tsx` |
| RF-05 — Upload XML | `callables/uploadXML.ts`, `services/xmlValidator.ts` | `components/XMLUploadPanel.tsx` |
| RF-06 — Mapeamento | `services/mappingService.ts`, `services/mappingPipelineManager.ts` | `pages/FiscalRulesPage.tsx` |
| RF-06.4 — Overrides | `callables/manageTaxCodeOverrides.ts`, `services/tenantTaxCodeService.ts` | `components/TaxCodeOverridesPanel.tsx` |
| RF-07 — Versionamento | `callables/manageFiscalRules.ts`, `services/fiscalRulesService.ts` | `components/FiscalRulesPanel.tsx`, `pages/FiscalRulesPage.tsx` |
| RF-08 — Integração | `callables/processXMLDirect.ts`, `services/avalaraService.ts`, `services/taskQueueManager.ts` | `components/ProcessingOverlay.tsx` |
| RF-09 — Logs | `services/auditLogger.ts` | `hooks/useIntegrationLogs.ts`, `pages/LogsPage.tsx` |
| RF-10 — Retenção | `callables/setRetentionPolicy.ts`, `services/retentionService.ts` | `pages/SettingsPage.tsx` |

---

### Integration Points

**Fluxo de dados principal (upload → confirmação):**
```
XMLUploadPanel → xmlService.uploadXML() → callable uploadXML
  → xmlValidator.validateQuick() + validate()
  → idempotencyManager.checkIdempotency()
  → mappingPipelineManager → mappingService.convertNFe55/57()
  → tenantTaxCodeService (aplica overrides)
  → stateManager.transitionState(PENDING → PROCESSING)
  → avalaraService.send()
  → stateManager.transitionState(PROCESSING → SENT)
  → taskQueueManager.enqueuePollingTask()
      → [Cloud Tasks] pollIntegrationStatus
          → avalaraService.checkStatus()
          → stateManager.transitionState(SENT → confirmed|rejected|FAILED)

Frontend: hooks/useIntegrationLogs (onSnapshot) → atualiza UI automaticamente
```

**Integrações externas:**
- Avalara Tax Compliance API — via `services/avalaraService.ts` (sandbox + produção)
- Google Secret Manager — via `utils/secretManager.ts` exclusivamente
- Google Cloud Tasks — via `services/taskQueueManager.ts` exclusivamente

## Architecture Validation Results

### Coherence Validation ✅

**Decision Compatibility:**
Todas as tecnologias são do mesmo ecossistema Google Cloud (Firebase Functions, Firestore, Cloud Storage, Cloud Tasks, Secret Manager) — compatibilidade total garantida pelo próprio runtime. TypeScript em ambas as camadas com diferenças de module system (CommonJS/ESM) explicitamente documentadas no project-context e nas decisões arquiteturais. Sem conflitos de versão identificados.

**Pattern Consistency:**
Naming conventions são coerentes entre backend e frontend (camelCase para campos Firestore, PascalCase para classes/componentes, prefixo `use` para hooks). O padrão de callable (auth → tenantAccess → lógica → auditoria → retorno) é uniforme. Anti-patterns documentados com exemplos de código.

**Structure Alignment:**
A estrutura de diretórios é consistente com as convenções do project-context.md. As fronteiras de callable → service → utils respeitam o princípio de separação de responsabilidades. O `AppProvider.tsx` como único ponto de mutação do estado global é suportado pela estrutura de hooks definida.

---

### Requirements Coverage Validation ✅

**Functional Requirements Coverage:**

| RF | Status | Decisão Arquitetural |
|---|---|---|
| RF-01 — Auth | ✅ | Firebase Auth + requireTenantAccess() + accessControl.ts |
| RF-02 — Tenants | ✅ | createTenant.ts + tenantService.ts |
| RF-03 — Usuários | ✅ | createUser.ts + updateUserAccess.ts + userService.ts |
| RF-04 — Credenciais | ✅ | saveCredentials.ts + Secret Manager + avalaraTokenManager.ts |
| RF-05 — Upload XML | ✅ | uploadXML.ts + xmlValidator.ts + limite 10MB |
| RF-06 — Mapeamento | ✅ | mappingPipelineManager.ts + mappingService.ts |
| RF-06.4/6.5 — Overrides | ✅ | manageTaxCodeOverrides.ts + schema subcoleção definido |
| RF-07 — Versionamento | ✅ | manageFiscalRules.ts + schema Firestore completo |
| RF-08 — Integração | ✅ | processXMLDirect.ts + avalaraService.ts + Cloud Tasks |
| RF-08.4 — Idempotência | ✅ | IdempotencyManager.checkIdempotency() |
| RF-09 — Logs | ✅ | auditLogger.ts + onSnapshot (useIntegrationLogs.ts) |
| RF-10 — Retenção | ✅ | Firestore TTL nativo + campo expiresAt + retentionService.ts |

**Non-Functional Requirements Coverage:**

| RNF | Status | Decisão Arquitetural |
|---|---|---|
| RNF-01 — Isolamento | ✅ | tenantCollection()/tenantDoc() obrigatórios |
| RNF-02 — Credenciais | ✅ | Secret Manager exclusivo para clientSecret |
| RNF-03 — Idempotência | ✅ | IdempotencyManager por hash |
| RNF-04 — Auditabilidade | ✅ | AuditLogger em toda transição e ação admin |
| RNF-05 — Escalabilidade | ✅ | Functions stateless + Cloud Tasks para jobs longos |
| RNF-07 — Tamanho XML | ✅ | validateQuick() rejeita antes de qualquer parsing |
| RNF-08 — Ambientes | ✅ | sandbox/production isolados por credential set |

---

### Implementation Readiness Validation ✅

**Decision Completeness:**
Todas as decisões críticas estão documentadas com versões verificadas. Schemas Firestore definidos para todos os novos tipos de documento. Padrões de processo com exemplos de código para os 3 fluxos críticos (nova callable, transição de estado, idempotência).

**Structure Completeness:**
Árvore completa com arquivos existentes e novos identificados como `[NOVO]`. Mapeamento RF → arquivo bidirecional (tabela + fluxo de dados principal). Fronteiras em 4 níveis (API, dados, estado, pipeline).

**Pattern Completeness:**
6 áreas de conflito identificadas e resolvidas com regras explícitas. Anti-patterns documentados com exemplos de código TypeScript.

---

### Gap Analysis Results

**Gaps Críticos:** Nenhum.

**Gaps Importantes:**
- Plugin pipeline (RF-06.2/6.3): `mappingPipelineManager` referenciado mas configuração de registro de plugins não especificada (código vs Firestore). Resolver na história de implementação de RF-06.

**Gaps Diferidos (decisão consciente):**
- Monitoramento e alertas (QA-02 do PRD) — diferido, sem data definida
- Notificação proativa de falhas (M-05 do PRD) — diferido para v2

---

### Architecture Completeness Checklist

**Requirements Analysis**

- [x] Project context thoroughly analyzed
- [x] Scale and complexity assessed
- [x] Technical constraints identified
- [x] Cross-cutting concerns mapped

**Architectural Decisions**

- [x] Critical decisions documented with versions
- [x] Technology stack fully specified
- [x] Integration patterns defined
- [x] Performance considerations addressed

**Implementation Patterns**

- [x] Naming conventions established
- [x] Structure patterns defined
- [x] Communication patterns specified
- [x] Process patterns documented

**Project Structure**

- [x] Complete directory structure defined
- [x] Component boundaries established
- [x] Integration points mapped
- [x] Requirements to structure mapping complete

---

### Architecture Readiness Assessment

**Overall Status:** READY FOR IMPLEMENTATION

**Confidence Level:** High — todos os 16 itens validados, nenhum gap crítico em aberto.

**Key Strengths:**
- Multi-tenancy como invariante arquitetural: impossível implementar sem respeitar o isolamento dado os helpers obrigatórios
- Máquina de estados com audit trail automático previne inconsistências de status
- Firestore TTL nativo para retenção elimina complexidade operacional de um scheduler separado
- onSnapshot como padrão de atualização em tempo real é zero-overhead para o stack já usado

**Areas for Future Enhancement:**
- Monitoramento e alertas (Cloud Monitoring + alertas por falha de integração)
- Notificação proativa (email/webhook em transição para FAILED)
- Self-service de onboarding de tenants
- Pipeline de CI/CD para substituir deploy manual

---

### Implementation Handoff

**AI Agent Guidelines:**
- Ler `architecture.md` + `project-context.md` antes de qualquer implementação
- Toda nova callable: seguir a sequência obrigatória documentada em Structure Patterns
- Todo novo documento Firestore: incluir `expiresAt` e calcular com base em `retentionDays` do tenant
- Qualquer mudança de status em `integrationLogs`: obrigatório via `StateManager.transitionState()`

**First Implementation Priority:**
Antes de qualquer nova feature, verificar se os seguintes serviços existem no codebase:
1. `fiscalRulesService.ts` — necessário para RF-07
2. `retentionService.ts` — necessário para RF-10
3. Configurar TTL policy no Firestore console para o campo `expiresAt`

Implementar na ordem: RF-07 → RF-06.4 → RF-10 → RF-09 (onSnapshot) → demais RFs
