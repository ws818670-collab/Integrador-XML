---
stepsCompleted: [1, 2, 3, 4]
status: complete
inputDocuments:
  - _bmad-output/planning-artifacts/prd-integrador-xml-001/prd.md
  - _bmad-output/planning-artifacts/architecture.md
  - _bmad-output/planning-artifacts/ux-designs/ux-Integrador-XML-2026-06-08/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-Integrador-XML-2026-06-08/EXPERIENCE.md
---

# Integrador-XML - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for Integrador-XML, decomposing the requirements from the PRD, UX Design, and Architecture into implementable stories.

## Requirements Inventory

### Functional Requirements

RF-01.1: The system must authenticate users via Firebase Authentication.
RF-01.2: Users with role `admin` have unrestricted access to all tenants.
RF-01.3: Non-admin users access only the tenants linked to their profile (`allowedClientIds`, `clientIds`).
RF-01.4: Access can be granted via direct linking or access groups.
RF-01.5: Every operation on a tenant must verify permission before executing.

RF-02.1: Tenants are created and managed exclusively by the internal team (admin).
RF-02.2: Each tenant has a unique identifier and data isolated from others.
RF-02.3: The system must support multiple active tenants simultaneously without data interference.

RF-03.1: Admins can create users and link them to one or more tenants.
RF-03.2: Admins can organize users into groups, granting access to multiple tenants via group.
RF-03.3: Linking and unlinking users to tenants is an exclusive admin operation.

RF-04.1: Each tenant has independent Avalara credentials for sandbox and production (client_id and client_secret).
RF-04.2: Credentials are stored securely via Secret Manager.
RF-04.3: Admins can create, update, and delete credentials for a tenant.
RF-04.4: The system automatically manages the OAuth 2.0 token lifecycle (acquisition and refresh).
RF-04.5: Sandbox and production credentials are completely isolated; one does not interfere with the other.

RF-05.1: The system accepts XML file uploads for NFe (model 55) and CTe (model 57).
RF-05.2: Quick validation must reject files above 10MB before any processing.
RF-05.3: The system must validate if the XML has valid structure for the informed model.
RF-05.4: Invalid XMLs must be rejected with a clear error message before creating a log entry.
RF-05.5: The user must explicitly select the environment (sandbox/production) before uploading.
RF-05.6: Selection of the production environment must require explicit user confirmation.

RF-06.1: The system converts fiscal XML to JSON format accepted by the Avalara Tax Compliance API.
RF-06.2: Conversion is performed by a configurable mapping plugin pipeline per model.
RF-06.3: Mapping plugins can be enabled, disabled, and ordered by admins.
RF-06.4: The system supports tax code overrides per tenant: custom fiscal code mappings per client.
RF-06.5: Tax code overrides can be loaded in bulk via Excel spreadsheet.
RF-06.6: The version of the mapping ruleset used in each integration is recorded.

RF-07.1: The system maintains multiple versions of fiscal rules per model (55 and 57).
RF-07.2: Only one version can be active per model per tenant.
RF-07.3: Versions can be activated, deactivated, and marked as deprecated.
RF-07.4: The system records which rule version was applied in each integration.
RF-07.5: Rollback to a previous version is possible with reason recorded.
RF-07.6: Complete history of rule applications is preserved.

RF-08.1: The system sends the converted JSON to the correct endpoint per environment (sandbox/production).
RF-08.2: The system queries the status of the submitted document via asynchronous polling.
RF-08.3: The integration result (success or failure with error code) is stored in the log.
RF-08.4: The system implements idempotency: the same XML (same hash + tenant + model) is not automatically reprocessed, returning the previous result.
RF-08.5: In case of failure, the user can trigger manual reprocessing.
RF-08.6: The system manages a task queue for asynchronous polling execution.

RF-09.1: Each integration generates a log record with: status, timestamps, model, environment, user, rule version applied.
RF-09.2: Logs are displayed in a panel with filters by status, date, model, and client.
RF-09.3: The system maintains an audit log of administrative actions (user creation, credential changes, etc.).
RF-09.4: Logs are segregated by tenant: one client cannot see another's logs.
RF-09.5: Admins have centralized access to logs of all tenants.

RF-10.1: The system applies a configurable retention policy to integration data.
RF-10.2: Expired data is automatically removed per tenant policy.
RF-10.3: Admins can trigger manual cleanup of expired data.

### NonFunctional Requirements

RNF-01: **Data isolation:** no tenant data can be accessed by another tenant without explicit permission.
RNF-02: **Credential security:** client_id and client_secret for Avalara are never exposed in logs or API responses; stored in Secret Manager.
RNF-03: **Idempotency:** the system must not integrate the same document twice with the same expected result.
RNF-04: **Auditability:** all admin actions and all integrations must be traceable with user, timestamp, and context.
RNF-05: **Scalability:** the Firebase + Cloud Functions architecture must support multiple tenants and parallel processing without degradation.
RNF-06: **Availability:** SLA not defined — recommend defining before commercial launch (e.g., 99.5% uptime).
RNF-07: **Maximum XML size:** 10MB per file.
RNF-08: **Staging environment:** each tenant operates independently in sandbox before going to production.

### Additional Requirements

- **Brownfield project:** stack already initialized in production — no new project setup required. Local setup: `npm install` + `npm run dev`.
- All Firestore paths MUST use `tenantCollection()` / `tenantDoc()` helpers — never construct paths manually.
- `requireTenantAccess(tenantId, request.auth)` must be called as the first operation in every callable function.
- All integration log status transitions MUST go through `StateManager.transitionState()` + `AuditLogger.logStateTransition()` — never update `status` directly in Firestore.
- Every new integration log document MUST include `expiresAt: Timestamp` — calculate from tenant `retentionDays` config.
- `AvalaraTokenManager` must be used for all Avalara authentication — never authenticate directly.
- `IdempotencyManager.checkIdempotency()` must be called before processing any XML.
- Firestore `onSnapshot` listener for real-time log updates must live in `hooks/useIntegrationLogs.ts` — never directly in a component.
- New backend callables required: `manageFiscalRules.ts` (RF-07), `manageTaxCodeOverrides.ts` (RF-06.4/6.5), `setRetentionPolicy.ts` (RF-10.1), `triggerManualCleanup.ts` (RF-10.3).
- New backend services required: `fiscalRulesService.ts` (RF-07), `retentionService.ts` (RF-10).
- New TypeScript types required: `fiscalRules.ts` (backend + frontend), `taxCodeOverride.ts` (backend), `integrationLog.ts` (frontend).
- Firestore TTL policy must be configured in the Firebase console for the `expiresAt` field before deploying RF-10.
- Architecture-recommended implementation order: RF-07 → RF-06.4 → RF-10 → RF-09 (onSnapshot) → remaining RFs.
- Plugin pipeline registration mechanism for RF-06.2/6.3 (code vs Firestore) must be resolved during RF-06 story implementation.
- Frontend loading states follow naming convention: `is{Feature}Loading: boolean` and `{feature}Error: string | null` in `GlobalAppState`.
- Every admin callable MUST call `AuditLogger.logAdminAction()` with `{ action, tenantId, performedBy: uid, before?, after?, timestamp }`.

### UX Design Requirements

UX-DR1: Implement the semantic color system from `DESIGN.md` — dark (default) and light themes via CSS custom properties, toggled by `data-theme` attribute on `<html>`. Status colors (PENDING=amber, PROCESSING=blue, SENT=violet, confirmed=green, rejected/FAILED=red) are fixed and must not be reused for decorative purposes.
UX-DR2: **Status badge component** — pill shape (rounded-full), semantic color pair (foreground + background-subtle), single word label (PENDING, PROCESSING, SENT, confirmed, rejected, FAILED), updates in real-time via onSnapshot without manual refresh, includes `aria-label="Status: {value}"`.
UX-DR3: **Environment badge component** — PRODUÇÃO (red `#EF4444`, border `#7F1D1D`) / SANDBOX (green `#10B981`, border `#065F46`), uppercase 11px with tracking, always visible in topbar during operation, clicking opens environment selector, `aria-label="Ambiente: produção"` or `"Ambiente: sandbox"`. Confirmation dialog required when switching to production.
UX-DR4: **Confirmation dialog** for production environment actions and destructive operations — title in red for production, text explicitly naming the tenant and environment, "Confirmar" button uses `button-danger` style, `role="dialog"` + `aria-labelledby`, `Escape` closes, `Enter` confirms.
UX-DR5: **Upload zone component** — drag-and-drop with click-to-select fallback, accepts multiple XMLs per upload, instant per-file validation (>10MB shows inline rejection badge), per-file card showing name/size/validation status + remove button, invalid files do not block valid files, progress overlay during processing (counter "Processando X de Y arquivos…" + cancel button), `role="button"` + `aria-describedby`.
UX-DR6: **Dashboard page** (`/`) — status counters (total by each integration state) for active tenant, recent integrations list with real-time status badges, active tenant and environment displayed prominently.
UX-DR7: **Logs page** (`/logs`) — real-time table via `onSnapshot` with filterable columns (status, date, model, environment), clickable rows expanding to detail panel showing full status transition timeline with timestamps, rule version applied, error message (if any), and "Reprocessar" button for FAILED/rejected states. Brief highlight (200ms) on row when status updates.
UX-DR8: **Sidebar** with role-based navigation — Operador: Dashboard, Upload XML, Logs; Admin: same + ADMINISTRAÇÃO section (Tenants, Usuários) + CONFIGURAÇÕES section (Credenciais, Regras Fiscais, Tax Codes, Retenção). Active nav item uses `primary-subtle` background + `primary` text.
UX-DR9: **Topbar** — logo left, tenant selector dropdown (visible if user has access to >1 tenant, active tenant has checkmark, switching tenant reloads global state without logout), env badge, dark/light theme toggle (preference saved via `saveUserPreferences()`), user avatar + name.
UX-DR10: **Loading and empty states** — skeleton rows (3–5, matching expected table layout) for all lists during data loading; no generic centered spinner. Context-aware empty state: subheading text + action button when applicable ("Fazer primeiro upload"). Session expiry: toast "Sua sessão expirou. Fazendo login novamente." + redirect to `/login` with return URL. No-tenant-access: silent redirect to Dashboard + toast "Você não tem acesso a este tenant."
UX-DR11: **Production environment visual reinforcement** — when production is the active environment, a subtle red horizontal stripe appears at the top of the sidebar as passive context reinforcement.
UX-DR12: **Accessibility floor (WCAG 2.1 AA)** — explicit labels on all inputs and selects (never placeholder-only as label), dialogs with `role="dialog"` + `aria-labelledby`, status badges with `aria-label`, toast with `aria-live="polite"`, upload zone with `role="button"` + `aria-describedby`, `Tab` follows reading order in all forms.
UX-DR13: **Microcopy in Brazilian Portuguese** — all user-facing strings in pt-BR, action-oriented error messages (e.g., "Tente reprocessar", "Verifique o arquivo"), no technical jargon visible to operators, no stack traces or raw Avalara API messages shown to operators. Admins may see additional technical detail (error code, model, rule version) — still in Portuguese.
UX-DR14: **User management UI** (`/admin/users`) — CRUD: create users, link users to tenants via `allowedClientIds`, create and manage access groups, assign groups to users.
UX-DR15: **Tenant management UI** (`/admin/tenants`) — CRUD: create tenants (name + CNPJ), update, list all tenants with tenant selector.
UX-DR16: **Credentials management UI** (`/settings/credentials`) — Avalara credentials form per tenant per environment (sandbox / production tabs), `clientId` visible, `clientSecret` write-only (masked), save confirmation toast, isolated failure handling per environment.
UX-DR17: **Fiscal Rules management UI** (`/settings/fiscal-rules`) — list rule versions per model (55/57), activate/deactivate/deprecate actions, rollback with reason input, version history visible.
UX-DR18: **Tax Codes Overrides UI** (`/settings/tax-codes`) — list current overrides table, bulk import via Excel upload (drag-and-drop or click), per-override inline editing.
UX-DR19: **Data retention settings UI** (`/settings/retention`) — configure `retentionDays` per tenant, show current expiry policy summary, "Executar limpeza manual" button triggering `triggerManualCleanup` callable with confirmation dialog.
UX-DR20: **JetBrains Mono font** for fiscal data display — 44-digit access keys, SHA-256 hashes, Avalara document IDs; applied via `font-mono` CSS class throughout all data tables and detail panels.

### FR Coverage Map

RF-01.1–1.5: Épico 1 — Firebase Auth + custom claims + requireTenantAccess em toda callable
RF-02.1–2.3: Épico 1 — CRUD de tenants exclusivo do admin
RF-03.1–3.3: Épico 1 — CRUD de usuários e grupos de acesso
RF-04.1–4.5: Épico 2 — Credenciais Avalara por tenant/ambiente + OAuth lifecycle + Secret Manager
RF-05.1–5.6: Épico 3 — Upload + validação de XML (10MB, estrutura, seleção de ambiente)
RF-06.1: Épico 3 — Conversão XML → JSON para Avalara (NFe55 + CTe57)
RF-06.2–6.3: Épico 5 — Plugin pipeline configurável por modelo (ativar/desativar/ordenar)
RF-06.4–6.5: Épico 5 — Tax code overrides por tenant + bulk import via Excel
RF-06.6: Épico 5 — Versão de ruleset registrada em cada integração
RF-07.1–7.6: Épico 5 — Versões de regras fiscais por modelo + rollback com motivo
RF-08.1–8.6: Épico 3 — Envio ao Avalara + polling assíncrono (Cloud Tasks) + idempotência + reprocessamento manual
RF-09.1–9.5: Épico 4 — Logs em tempo real (onSnapshot) + filtros + auditoria + acesso admin centralizado
RF-10.1–10.3: Épico 6 — Política de retenção por tenant + TTL automático (Firestore) + limpeza manual

## Epic List

### Épico 1: Fundação — Autenticação, Tenants e Usuários
Operadores fazem login e acessam dados do(s) seu(s) tenant(s) com isolamento total. Admins criam e gerenciam tenants, usuários e grupos de acesso. Interface base da aplicação (sidebar por papel, topbar com seletor de tenant, tema dark/light) operacional.
**RFs cobertos:** RF-01.1–1.5, RF-02.1–2.3, RF-03.1–3.3
**UX-DRs cobertos:** UX-DR1, UX-DR8, UX-DR9, UX-DR10, UX-DR12, UX-DR13, UX-DR14, UX-DR15

### Épico 2: Configuração de Credenciais Avalara
Admins configuram credenciais Avalara (sandbox e produção) por tenant de forma segura. O sistema gerencia o ciclo de vida do token OAuth automaticamente sem intervenção manual.
**RFs cobertos:** RF-04.1–4.5
**UX-DRs cobertos:** UX-DR16

### Épico 3: Upload, Validação e Integração de XMLs Fiscais
Operadores fazem upload de XMLs de NFe/CTe; o sistema valida, converte e integra ao Avalara Tax Compliance. O resultado da integração aparece imediatamente no painel de logs.
**RFs cobertos:** RF-05.1–5.6, RF-06.1, RF-08.1–8.6
**UX-DRs cobertos:** UX-DR3, UX-DR4, UX-DR5, UX-DR6, UX-DR11

### Épico 4: Monitoramento em Tempo Real e Auditoria
Operadores e admins acompanham o status de cada integração em tempo real, consultam o histórico completo de transições e podem reprocessar documentos com falha diretamente pelo painel.
**RFs cobertos:** RF-09.1–9.5
**UX-DRs cobertos:** UX-DR2, UX-DR7, UX-DR20

### Épico 5: Configuração Fiscal — Regras de Mapeamento e Tax Codes
Admins gerenciam versões de regras fiscais por modelo (ativar/desativar/deprecar/rollback), configuram o pipeline de plugins e definem overrides de código fiscal por tenant com importação em lote via Excel.
**RFs cobertos:** RF-06.2–6.6, RF-07.1–7.6
**UX-DRs cobertos:** UX-DR17, UX-DR18

### Épico 6: Retenção e Ciclo de Vida de Dados
Admins configuram a política de retenção de dados por tenant. Documentos expirados são removidos automaticamente pelo Firestore TTL. Admins podem acionar limpeza manual quando necessário.
**RFs cobertos:** RF-10.1–10.3
**UX-DRs cobertos:** UX-DR19

---

## Épico 1: Fundação — Autenticação, Tenants e Usuários

Operadores fazem login e acessam dados do(s) seu(s) tenant(s) com isolamento total. Admins criam e gerenciam tenants, usuários e grupos de acesso. Interface base da aplicação (sidebar por papel, topbar com seletor de tenant, tema dark/light) operacional.

### História 1.1: Sistema de Design — Tokens de Cor e Temas Dark/Light

Como operador ou admin,
Quero que a aplicação suporte temas dark e light com um sistema de cores consistente e semântico,
Para que eu possa trabalhar confortavelmente no ambiente visual preferido e toda informação de status seja imediatamente legível.

**Critérios de Aceite:**

**Dado** que acesso a aplicação pela primeira vez
**Quando** ela carrega
**Então** o tema dark está ativo por padrão (background `#0F172A`, superfícies elevadas `#1E293B`)
**E** todas as cores estão declaradas como CSS custom properties (ex: `--color-background`, `--color-primary`, `--color-status-confirmed`)

**Dado** que clico no toggle de tema no topbar
**Quando** seleciono o tema light
**Então** todas as superfícies mudam para a paleta light via `data-theme="light"` no elemento `<html>` sem recarregar a página
**E** a preferência é salva no Firestore via `saveUserPreferences()`

**Dado** que retorno em uma sessão futura
**Quando** a aplicação carrega
**Então** minha preferência de tema salva anteriormente é aplicada imediatamente

**Dado** que qualquer status de integração é exibido em qualquer tela
**Quando** visualizo um badge de status
**Então** as cores semânticas aplicadas são: PENDING=âmbar(`#F59E0B`), PROCESSING=azul(`#3B82F6`), SENT=violeta(`#8B5CF6`), confirmed=verde(`#10B981`), rejected/FAILED=vermelho(`#EF4444`)
**E** essas cores não são usadas para nenhuma outra finalidade decorativa

**Dado** que visualizo dados fiscais (chaves de 44 dígitos, hashes SHA-256, IDs Avalara)
**Quando** eles são renderizados em tabelas ou painéis de detalhe
**Então** a fonte JetBrains Mono é aplicada via classe `font-mono`

**Dado** que qualquer tema está ativo
**Quando** verifico o contraste de texto sobre fundo
**Então** a proporção WCAG 2.1 AA (≥4.5:1) é atendida em todos os pares texto/fundo da interface

---

### História 1.2: Layout Base — Sidebar e Topbar com Navegação por Papel

Como operador ou admin,
Quero que o layout da aplicação mostre sempre meu contexto de tenant e ambiente ativos,
Para que eu nunca opere acidentalmente no tenant ou ambiente errado.

**Critérios de Aceite:**

**Dado** que estou logado como operador
**Quando** visualizo a sidebar
**Então** vejo apenas: seção MENU com Dashboard, Upload XML e Logs — sem seções de ADMINISTRAÇÃO ou CONFIGURAÇÕES

**Dado** que estou logado como admin
**Quando** visualizo a sidebar
**Então** vejo: MENU (Dashboard, Upload XML, Logs) + seção ADMINISTRAÇÃO (Tenants, Usuários) + seção CONFIGURAÇÕES (Credenciais, Regras Fiscais, Tax Codes, Retenção)

**Dado** que estou na topbar
**Quando** a página carrega
**Então** vejo: badge de ambiente (SANDBOX em verde `#10B981` / PRODUÇÃO em vermelho `#EF4444`), toggle de tema dark/light, nome do usuário e avatar

**Dado** que tenho acesso a mais de um tenant
**Quando** visualizo a topbar
**Então** um dropdown de seleção de tenant está visível; ao clicar, meus tenants acessíveis são listados com o ativo marcado com checkmark

**Dado** que mudo de tenant no dropdown
**Quando** seleciono um tenant diferente
**Então** o estado global da aplicação é recarregado para o novo tenant sem logout ou reload de página

**Dado** que o ambiente de produção está ativo
**Quando** visualizo a sidebar
**Então** uma faixa vermelha sutil aparece no topo da sidebar como reforço passivo de contexto

**Dado** que o item de navegação da rota atual está ativo
**Quando** ele é renderizado na sidebar
**Então** usa background `primary-subtle` (`#1E3A5F`) e texto na cor `primary` (`#3B82F6`)

**Dado** que uma lista ou tabela está carregando dados
**Quando** a requisição está em andamento
**Então** são exibidos skeleton rows (3–5 linhas) correspondendo ao layout da tabela esperada — sem spinner genérico no centro da tela

**Dado** que uma lista está vazia
**Quando** ela é renderizada
**Então** uma mensagem contextual em português é exibida com botão de ação primária quando aplicável (ex: "Fazer primeiro upload")

**Dado** que minha sessão Firebase expira
**Quando** tento interagir com a aplicação
**Então** um toast com `aria-live="polite"` exibe: "Sua sessão expirou. Fazendo login novamente."
**E** sou redirecionado para `/login` com a URL de retorno preservada como parâmetro

**Dado** que sou operador e navego para qualquer rota restrita a admin
**Quando** a rota é acessada
**Então** sou silenciosamente redirecionado para o Dashboard com toast: "Você não tem acesso a esta página."

---

### História 1.3: Autenticação e Controle de Acesso Multi-Tenant

Como usuário (operador ou admin),
Quero fazer login com segurança e ter acesso apenas aos tenants que estou autorizado,
Para que os dados de cada tenant permaneçam completamente isolados entre clientes.

**Critérios de Aceite:**

**Dado** que acesso `/login` com credenciais Firebase válidas
**Quando** completo o login
**Então** sou redirecionado para o Dashboard (`/`) com o primeiro tenant acessível já selecionado

**Dado** que sou um usuário não-admin tentando acessar um tenant fora do meu `allowedClientIds`/`clientIds`/`groupIds`
**Quando** o sistema verifica meu acesso
**Então** sou silenciosamente redirecionado para o Dashboard com toast: "Você não tem acesso a este tenant."

**Dado** que qualquer callable function é executada no backend
**Quando** ela inicia
**Então** `request.auth` é verificado como primeira operação; se ausente, `functions.https.HttpsError('unauthenticated', 'Autenticação necessária.')` é lançado

**Dado** que qualquer callable acessa dados de um tenant específico
**Quando** ela executa após verificar auth
**Então** `requireTenantAccess(tenantId, request.auth)` é chamado antes de qualquer operação de dados

**Dado** que tenho custom claim `role: 'admin'`
**Quando** acesso o sistema
**Então** posso visualizar e acessar todos os tenants e todas as seções admin da interface

**Dado** que sou um operador comum
**Quando** navego diretamente para `/admin/*` ou `/settings/*`
**Então** sou redirecionado para o Dashboard (`/`) sem mensagem de erro exposta

---

### História 1.4: Gestão de Tenants pelo Admin

Como admin,
Quero criar e gerenciar tenants no sistema,
Para que possa fazer o onboarding de novos clientes e manter suas configurações básicas.

**Critérios de Aceite:**

**Dado** que sou admin em `/admin/tenants`
**Quando** a página carrega
**Então** vejo a lista de todos os tenants (nome, CNPJ, data de criação) com skeleton rows durante o carregamento inicial

**Dado** que clico em "Novo Tenant" e preencho nome e CNPJ
**Quando** salvo
**Então** o tenant é criado via callable `createTenant` com `tenantId` único
**E** vejo toast: "Tenant criado com sucesso"
**E** o novo tenant aparece na lista imediatamente

**Dado** que um tenant é persistido no Firestore
**Quando** o documento é escrito
**Então** o path usa o helper `tenantDoc()` — nunca um path Firestore construído manualmente

**Dado** que clico em um tenant para editar
**Quando** salvo as alterações
**Então** a atualização é enviada via callable `updateTenant` com `requireTenantAccess` verificado
**E** `AuditLogger.logAdminAction({ action: 'update-tenant', tenantId, performedBy, before, after, timestamp })` é registrado

**Dado** que a lista de tenants está vazia
**Quando** a página é renderizada
**Então** vejo a mensagem "Nenhum tenant cadastrado" com botão "Criar primeiro tenant"

**Dado** que não sou admin
**Quando** tento acessar `/admin/tenants`
**Então** sou redirecionado para `/`

---

### História 1.5: Gestão de Usuários e Grupos de Acesso

Como admin,
Quero criar usuários, organizá-los em grupos e controlar quais tenants cada um pode acessar,
Para que cada operador veja apenas os dados dos clientes autorizados.

**Critérios de Aceite:**

**Dado** que sou admin em `/admin/users`
**Quando** a página carrega
**Então** vejo a lista de usuários (nome, email, tenants/grupos vinculados) com skeleton rows durante o carregamento

**Dado** que clico em "Novo Usuário" e preencho nome e email
**Quando** salvo
**Então** o usuário é criado via callable `createUser`
**E** vejo toast: "Usuário criado com sucesso"

**Dado** que seleciono um usuário e o vinculo a um tenant
**Quando** salvo
**Então** callable `updateUserAccess` é chamado com `allowedClientIds` atualizado
**E** `AuditLogger.logAdminAction({ action: 'update-user-access', tenantId, performedBy, before, after, timestamp })` é registrado

**Dado** que crio um grupo e adiciono tenants a ele
**Quando** associo um usuário a esse grupo
**Então** o usuário herda acesso a todos os tenants do grupo via campo `groupIds`

**Dado** que desvínculo um usuário de um tenant
**Quando** confirmado
**Então** o acesso é removido imediatamente sem necessidade de relogin do usuário afetado

**Dado** que qualquer operação administrativa de usuário é executada
**Quando** a callable é concluída com sucesso
**Então** `AuditLogger.logAdminAction()` é chamado com: action, tenantId, performedBy (uid), campos before e after, e timestamp

---

## Épico 2: Configuração de Credenciais Avalara

Admins configuram credenciais Avalara (sandbox e produção) por tenant de forma segura. O sistema gerencia o ciclo de vida do token OAuth automaticamente sem intervenção manual.

### História 2.1: Backend de Credenciais Avalara — Armazenamento Seguro e Ciclo de Vida do Token

Como admin,
Quero que as credenciais Avalara sejam armazenadas com segurança e que o token OAuth seja gerenciado automaticamente,
Para que nenhuma credencial sensível fique exposta e o sistema se conecte ao Avalara de forma confiável.

**Critérios de Aceite:**

**Dado** que um admin envia credenciais Avalara via callable `saveCredentials`
**Quando** as credenciais são processadas
**Então** `clientId` é armazenado em `/tenants/{tenantId}/credentials/{env}` no Firestore
**E** `clientSecret` é armazenado exclusivamente no Google Secret Manager — nunca no Firestore, nunca em logs
**E** `AuditLogger.logAdminAction({ action: 'save-credentials', tenantId, environment, performedBy, timestamp })` é registrado

**Dado** que qualquer parte do sistema precisa das credenciais completas
**Quando** as solicita
**Então** usa `getCompleteCredentials(tenantId, environment)` — nunca monta o objeto de credenciais manualmente

**Dado** que o sistema precisa de um token OAuth Avalara
**Quando** `AvalaraTokenManager.getToken(tenantId, environment)` é chamado
**Então** o token em cache no Firestore é retornado se ainda válido (tempo restante > margem de segurança)
**E** se expirado ou ausente, um novo token é obtido via OAuth e cacheado por 24h

**Dado** que qualquer chamada à API Avalara é realizada
**Quando** o token é obtido
**Então** `AvalaraTokenManager` é usado — nunca uma chamada direta ao endpoint OAuth do Avalara

**Dado** que as credenciais de sandbox e produção existem para um mesmo tenant
**Quando** uma operação usa o ambiente sandbox
**Então** as credenciais e o token de produção não são acessados em nenhum momento — isolamento total por ambiente

**Dado** que um admin exclui credenciais de um ambiente
**Quando** a operação é confirmada
**Então** o `clientId` é removido do Firestore e o `clientSecret` é deletado do Secret Manager
**E** o token cacheado para aquele ambiente é invalidado
**E** a ação é registrada via `AuditLogger.logAdminAction`

**Dado** que `clientSecret` seria exposto acidentalmente
**Quando** uma callable retorna resposta ao frontend
**Então** `clientSecret` não aparece em nenhuma propriedade da resposta — apenas `clientId` pode ser lido

---

### História 2.2: Interface Admin de Credenciais por Tenant e Ambiente

Como admin,
Quero gerenciar as credenciais Avalara de cada tenant diretamente pela interface,
Para que eu possa configurar ou atualizar integrações sem acesso direto ao backend.

**Critérios de Aceite:**

**Dado** que sou admin em `/settings/credentials`
**Quando** a página carrega
**Então** vejo duas abas: "Sandbox" e "Produção" para o tenant ativo

**Dado** que seleciono a aba Sandbox
**Quando** credenciais já existem para esse ambiente
**Então** `clientId` é exibido em campo de texto visível
**E** `clientSecret` é exibido como campo mascarado ("••••••••") — write-only

**Dado** que preencho `clientId` e `clientSecret` e clico em Salvar
**Quando** a operação é concluída com sucesso
**Então** vejo toast: "Credenciais salvas com sucesso"
**E** os campos são reexibidos no estado mascarado (clientSecret)

**Dado** que ocorre um erro ao salvar credenciais de produção
**Quando** o sistema retorna falha
**Então** um toast de erro descritivo é exibido em português: "Erro ao salvar credencial de produção. Tente novamente."
**E** as credenciais de sandbox do mesmo tenant não são afetadas

**Dado** que clico em "Excluir Credenciais" para um ambiente
**Quando** confirmo no diálogo de confirmação
**Então** as credenciais são removidas via callable `saveCredentials` com payload de exclusão
**E** o diálogo usa `button-danger` e nomeia explicitamente o tenant e o ambiente na mensagem

**Dado** que não sou admin
**Quando** navego para `/settings/credentials`
**Então** sou redirecionado para o Dashboard

---

## Épico 3: Upload, Validação e Integração de XMLs Fiscais

Operadores fazem upload de XMLs de NFe/CTe; o sistema valida, converte e integra ao Avalara Tax Compliance. O resultado aparece imediatamente no painel de logs.

### História 3.1: Backend — Upload, Validação e Criação do Log de Integração

Como operador,
Quero que o sistema valide meu XML antes de qualquer processamento e registre cada tentativa de integração,
Para que arquivos inválidos sejam rejeitados imediatamente e eu tenha rastreabilidade completa desde o início.

**Critérios de Aceite:**

**Dado** que envio um arquivo XML via callable `uploadXML`
**Quando** ele chega ao backend
**Então** `XMLValidator.validateQuick()` é executado antes de qualquer outra operação
**E** arquivos acima de 10MB são rejeitados com `HttpsError('invalid-argument', 'Arquivo excede o limite de 10MB.')` sem criar registro de log

**Dado** que o arquivo passa na validação rápida de tamanho
**Quando** a validação estrutural é executada
**Então** `XMLValidator.validate(xmlContent, modelo)` verifica se o XML possui estrutura válida para o modelo informado (55 ou 57)
**E** XMLs com estrutura inválida são rejeitados com mensagem clara antes de criar qualquer log

**Dado** que o XML passa nas validações
**Quando** a idempotência é verificada
**Então** `IdempotencyManager.checkIdempotency(tenantId, xmlHash, model)` é chamado
**E** se o mesmo XML (mesmo hash SHA-256 + tenant + modelo) já foi processado, o resultado anterior é retornado sem reprocessamento

**Dado** que o XML é novo e válido
**Quando** o log de integração é criado no Firestore
**Então** o documento segue o schema completo: `{ id, tenantId, model, environment, status: 'PENDING', xmlHash, xmlFileName, xmlStoragePath, mappingRuleVersion: string | null, uploadedBy, createdAt, updatedAt, expiresAt, retryCount: 0 }`
**E** `mappingRuleVersion` é definido como `null` nesta história — o campo será preenchido com o ID da versão ativa quando `FiscalRulesService` for implementado na História 5.2; documentos com `null` são válidos e representam integrações criadas antes do versionamento de regras
**E** `expiresAt` é calculado como `now + 90 dias` (padrão hardcoded nesta história — a história 6.1 tornará este valor configurável por tenant)
**E** o documento é criado via `tenantDoc()` helper — nunca path manual

**Dado** que o log é criado com status PENDING
**Quando** qualquer transição de status ocorre posteriormente
**Então** `StateManager.transitionState()` é usado — nunca atualização direta do campo `status` no Firestore

---

### História 3.2: Backend — Conversão XML→JSON e Envio ao Avalara

Como operador,
Quero que o sistema converta automaticamente meu XML para o formato aceito pelo Avalara e o envie,
Para que a integração aconteça sem nenhuma intervenção técnica minha.

**Critérios de Aceite:**

**Dado** que um log de integração existe com status PENDING
**Quando** o processamento é iniciado via `processXMLDirect`
**Então** `StateManager.transitionState(tenantId, logId, 'PENDING', 'PROCESSING')` é chamado
**E** `AuditLogger.logStateTransition(tenantId, logId, 'PENDING', 'PROCESSING', context)` é registrado

**Dado** que o status é PROCESSING
**Quando** a conversão é executada
**Então** `MappingPipelineManager` orquestra os plugins registrados para o modelo (55 ou 57)
**E** NFe modelo 55 usa `mappingService.convertNFe55()`; CTe modelo 57 usa `mappingService.convertCTe57()`
**E** `tenantTaxCodeService` aplica os overrides de tax code do tenant sobre o JSON gerado

**Dado** que o JSON de integração está pronto
**Quando** é enviado ao Avalara
**Então** `avalaraService.send(tenantId, environment, jsonPayload)` é chamado
**E** o endpoint correto é usado: `api-gateway.sandbox.avalarabrasil.com.br` (sandbox) ou `api-gateway.avalarabrasil.com.br` (produção)
**E** o token é obtido via `AvalaraTokenManager` — nunca autenticação direta

**Dado** que o Avalara aceita o documento
**Quando** a resposta é recebida
**Então** `StateManager.transitionState(tenantId, logId, 'PROCESSING', 'SENT')` é chamado
**E** `avalaraDocumentId` e `jsonStoragePath` são registrados no log de integração

**Dado** que o envio ao Avalara falha com erro técnico
**Quando** o erro é tratado
**Então** `StateManager.transitionState(tenantId, logId, 'PROCESSING', 'FAILED')` é chamado
**E** `errorMessage` é salvo no log (mensagem limpa, sem stack trace)
**E** o erro é lançado como `functions.https.HttpsError` — nunca `Error` puro

---

### História 3.3: Backend — Polling Assíncrono via Cloud Tasks e Máquina de Estados

Como operador,
Quero que o sistema consulte automaticamente o resultado da integração no Avalara sem bloquear minha interface,
Para que eu receba a confirmação final sem precisar aguardar ou recarregar a página.

**Critérios de Aceite:**

**Dado** que um documento foi enviado ao Avalara com sucesso (status SENT)
**Quando** o estado é atualizado para SENT
**Então** `TaskQueueManager.enqueuePollingTask(tenantId, logId, avalaraDocumentId, environment)` é chamado para enfileirar o polling via Google Cloud Tasks
**E** nenhum polling síncrono é realizado dentro da Cloud Function principal (timeout máximo 2min)

**Dado** que a Cloud Task de polling é executada
**Quando** `pollIntegrationStatus` callable é acionado pelo Cloud Tasks
**Então** `avalaraService.checkStatus(tenantId, avalaraDocumentId, environment)` é chamado para consultar o status atual

**Dado** que o Avalara retorna status "confirmed"
**Quando** o resultado é processado
**Então** `StateManager.transitionState(tenantId, logId, 'SENT', 'confirmed')` é chamado
**E** `AuditLogger.logStateTransition` é registrado com todos os campos obrigatórios

**Dado** que o Avalara retorna status de rejeição
**Quando** o resultado é processado
**Então** `StateManager.transitionState(tenantId, logId, 'SENT', 'rejected')` é chamado
**E** o código de erro e mensagem do Avalara são salvos no campo `errorMessage` do log (sem expor ao operador diretamente)

**Dado** que o polling falha por erro técnico (timeout, rede, etc.)
**Quando** o erro é tratado
**Então** `StateManager.transitionState(tenantId, logId, 'SENT', 'FAILED')` é chamado
**E** a Cloud Task não reprocessa automaticamente — reprocessamento fica disponível manualmente

---

### História 3.4: Backend — Reprocessamento Manual de Integrações com Falha

Como operador,
Quero poder acionar o reprocessamento de documentos que falharam,
Para que eu resolva falhas pontuais sem precisar fazer um novo upload do mesmo arquivo.

**Critérios de Aceite:**

**Dado** que um log de integração está no estado FAILED ou rejected
**Quando** o operador aciona o reprocessamento via callable `reprocessXML`
**Então** `requireTenantAccess(tenantId, request.auth)` é verificado
**E** o campo `retryCount` do log é incrementado em 1
**E** o estado é redefinido para PENDING via `StateManager.transitionState(tenantId, logId, currentStatus, 'PENDING')`
**E** o fluxo de conversão e envio é reiniciado (mesmo pipeline da História 3.2)

**Dado** que o reprocessamento é iniciado
**Quando** a idempotência é verificada
**Então** o reprocessamento é permitido — `IdempotencyManager` não bloqueia retries, apenas registra o `retryCount` incrementado

**Dado** que o log está no estado PENDING, PROCESSING ou SENT
**Quando** o operador tenta reprocessar
**Então** `HttpsError('failed-precondition', 'Documento já está em processamento ou foi integrado com sucesso.')` é retornado

**Dado** que o reprocessamento é concluído com sucesso
**Quando** o Avalara confirma
**Então** o log atualiza para "confirmed" seguindo o mesmo fluxo de polling da História 3.3

---

### História 3.5: Interface de Upload — Seleção de Ambiente e Zona de Drag-and-Drop

Como operador,
Quero fazer upload de múltiplos XMLs com validação visual imediata e confirmação explícita do ambiente,
Para que eu nunca envie acidentalmente para produção e saiba instantaneamente quais arquivos são válidos.

**Critérios de Aceite:**

**Dado** que acesso a página de Upload XML (`/upload`)
**Quando** ela carrega
**Então** vejo o badge de ambiente (SANDBOX/PRODUÇÃO) repetido abaixo do título da página, além do topbar

**Dado** que clico no badge de ambiente para trocar para produção
**Quando** o diálogo de confirmação abre
**Então** o título do diálogo está em vermelho, o texto nomeia explicitamente o tenant ativo e o ambiente "Produção"
**E** o botão de confirmação usa estilo `button-danger`
**E** pressionar `Escape` cancela sem alterar o ambiente

**Dado** que arrasto um ou mais arquivos XML para a zona de drop
**Quando** os arquivos são soltos
**Então** cada arquivo recebe um card inline com: nome, tamanho e status de validação (✅ válido / ❌ inválido com motivo)
**E** arquivos acima de 10MB exibem badge inline: "Arquivo excede 10MB" e ficam desabilitados para envio
**E** arquivos inválidos não bloqueiam o envio dos válidos

**Dado** que clico em "Processar X arquivos" (apenas arquivos válidos selecionados)
**Quando** o processamento inicia
**Então** um overlay de progresso aparece com contador: "Processando 1 de X…", "2 de X…"
**E** um botão "Cancelar" fica disponível até o envio ao Avalara ser iniciado

**Dado** que o processamento termina
**Quando** todos os arquivos foram enviados
**Então** sou redirecionado automaticamente para a página de Logs (`/logs`)

**Dado** que um arquivo é rejeitado na validação backend
**Quando** o erro retorna
**Então** um toast não-destrutivo exibe: "1 arquivo rejeitado" com detalhe inline no card do arquivo
**E** os demais arquivos válidos continuam disponíveis para envio

---

### História 3.6: Dashboard com Contadores de Status e Integrações Recentes

Como operador ou admin,
Quero ver um resumo visual do estado das integrações do meu tenant ativo ao entrar no sistema,
Para que eu saiba imediatamente se há falhas ou pendências que precisam de atenção.

**Critérios de Aceite:**

**Dado** que acesso o Dashboard (`/`)
**Quando** a página carrega
**Então** vejo contadores agrupados por status de integração: total de PENDING, PROCESSING, SENT, confirmed, rejected, FAILED para o tenant ativo

**Dado** que os contadores estão carregando
**Quando** os dados ainda não chegaram
**Então** skeleton placeholders são exibidos no lugar dos números — sem spinner

**Dado** que visualizo a seção de integrações recentes
**Quando** ela carrega
**Então** vejo as últimas N integrações com: badge de status, modelo (NF-e 55 / CT-e 57), nome do arquivo, timestamp de criação

**Dado** que o ambiente de produção está ativo
**Quando** o Dashboard é exibido
**Então** o badge PRODUÇÃO em vermelho está visível no topbar e a faixa vermelha na sidebar está presente

**Dado** que mudo de tenant no seletor
**Quando** o novo tenant é selecionado
**Então** todos os contadores e a lista de integrações recentes são recarregados para o novo tenant

---

## Épico 4: Monitoramento em Tempo Real e Auditoria

Operadores e admins acompanham o status de cada integração em tempo real, consultam o histórico completo de transições e podem reprocessar documentos com falha diretamente pelo painel.

### História 4.1: Hook de Integração em Tempo Real — useIntegrationLogs com onSnapshot

Como operador ou admin,
Quero que a interface reflita automaticamente as mudanças de status das integrações sem precisar recarregar a página,
Para que eu acompanhe o progresso em tempo real sem nenhuma ação manual.

**Critérios de Aceite:**

**Dado** que o hook `useIntegrationLogs` é montado para um tenant ativo
**Quando** ele inicializa
**Então** um listener `onSnapshot` é configurado na coleção `/tenants/{tenantId}/integrationLogs` com query ordenada por `createdAt desc`
**E** o estado global é atualizado via `setState(prev => ({ ...prev, logs: snapshot.docs.map(d => d.data()) }))` a cada mudança

**Dado** que um documento de log é atualizado no Firestore (ex: status muda de SENT para confirmed)
**Quando** o snapshot é recebido pelo listener
**Então** o componente LogsPage exibe o novo status sem nenhuma ação do usuário (sem F5, sem botão "Atualizar")

**Dado** que o hook é desmontado (componente sai da tela)
**Quando** o cleanup é executado no `useEffect return`
**Então** o listener `unsubscribe()` é chamado para evitar memory leaks

**Dado** que o onSnapshot retorna erro (ex: permissão negada)
**Quando** o erro é tratado no segundo callback do listener
**Então** o erro é propagado para o estado global via `setState(prev => ({ ...prev, logsError: error.message }))`
**E** nenhum erro técnico bruto é exibido diretamente ao operador

**Dado** que o tenant ativo muda (via seletor no topbar)
**Quando** o tenant anterior é desmontado
**Então** o listener anterior é cancelado e um novo listener é configurado para o novo tenant

**Dado** que o hook é invocado
**Quando** verifica o local de definição
**Então** está em `hooks/useIntegrationLogs.ts` — nunca diretamente em um componente

---

### História 4.2: Interface de Logs — Tabela Filtrável com Detalhe e Reprocessamento

Como operador ou admin,
Quero visualizar todas as integrações com filtros e ver o histórico completo de cada documento,
Para que eu identifique falhas rapidamente e possa reprocessar sem sair da tela.

**Critérios de Aceite:**

**Dado** que acesso `/logs`
**Quando** a página carrega
**Então** vejo uma tabela com as integrações do tenant ativo, alimentada pelo hook `useIntegrationLogs`
**E** cada linha exibe: badge de status (semântico, via UX-DR2), modelo (NF-e 55 / CT-e 57), nome do arquivo, ambiente (badge SANDBOX/PRODUÇÃO), timestamp, usuário que fez o upload

**Dado** que o status de uma integração muda enquanto estou na página
**Quando** o onSnapshot entrega a atualização
**Então** o badge de status da linha é atualizado sem reload
**E** a linha recebe um highlight sutil (duração 200ms) para chamar atenção à mudança

**Dado** que filtro por status (ex: FAILED)
**Quando** aplico o filtro
**Então** apenas as integrações com aquele status são exibidas na tabela
**E** os filtros disponíveis são: status, data (período), modelo (55/57), ambiente

**Dado** que clico em uma linha da tabela
**Quando** o detalhe abre (expand inline ou painel lateral)
**Então** vejo: linha do tempo completa com timestamps de cada transição de estado, versão de regra de mapeamento aplicada (`mappingRuleVersion`), mensagem de erro limpa se houver (`errorMessage`)
**E** chaves fiscais de 44 dígitos e hashes SHA-256 são exibidos em fonte `font-mono` (JetBrains Mono)

**Dado** que o status da integração é FAILED ou rejected
**Quando** visualizo o detalhe
**Então** o botão "Reprocessar" está visível e ativo
**E** ao clicar, a callable `reprocessXML` é invocada (implementada na História 3.4)
**E** o badge da linha atualiza para PENDING em tempo real via onSnapshot

**Dado** que a tabela está carregando pela primeira vez
**Quando** os dados ainda não chegaram
**Então** skeleton rows (5 linhas) são exibidos no lugar da tabela — sem spinner central

**Dado** que não há integrações para o filtro aplicado
**Quando** a tabela renderiza
**Então** vejo: "Nenhuma integração encontrada para este período" com botão "Fazer primeiro upload"

**Dado** que cada status badge é renderizado
**Quando** é exibido
**Então** possui `aria-label="Status: {valor}"` para que leitores de tela não dependam apenas da cor

---

### História 4.3: Log de Auditoria de Ações Administrativas e Acesso Centralizado pelo Admin

Como admin,
Quero que todas as ações administrativas sejam registradas automaticamente e que eu possa acessar logs de todos os tenants de forma centralizada,
Para que haja rastreabilidade completa e eu possa investigar qualquer incidente sem depender de logs externos.

**Critérios de Aceite:**

**Dado** que qualquer callable administrativa é executada (criar tenant, alterar credencial, vincular usuário, alterar regra fiscal, alterar retenção)
**Quando** ela conclui com sucesso
**Então** `AuditLogger.logAdminAction({ action, tenantId, performedBy: uid, before?, after?, timestamp })` é registrado em `/tenants/{tenantId}/auditLogs/{logId}`
**E** o registro contém no mínimo: action (string descritiva), tenantId, performedBy (uid), timestamp

**Dado** que uma transição de estado de integração ocorre
**Quando** `StateManager.transitionState()` é chamado
**Então** `AuditLogger.logStateTransition(tenantId, logId, fromStatus, toStatus, context)` é sempre chamado logo após — nunca uma transição sem auditoria

**Dado** que sou admin acessando `/logs`
**Quando** visualizo o painel de logs
**Então** tenho acesso a integrações de todos os tenants — não apenas do tenant atualmente selecionado no topbar
**E** a tabela exibe uma coluna adicional "Tenant" para identificar a origem de cada log

**Dado** que sou operador (não admin) acessando `/logs`
**Quando** visualizo o painel
**Então** vejo somente logs dos tenants que estou autorizado a acessar — a coluna "Tenant" não é exibida se apenas um tenant está acessível

**Dado** que um log de auditoria é criado
**Quando** verifico o path no Firestore
**Então** está em `/tenants/{tenantId}/auditLogs/{logId}` criado via `tenantCollection()` helper
**E** contém `expiresAt` calculado com base na política de retenção do tenant

---

## Épico 5: Configuração Fiscal — Regras de Mapeamento e Tax Codes

Admins gerenciam versões de regras fiscais por modelo (ativar/desativar/deprecar/rollback), configuram o pipeline de plugins e definem overrides de código fiscal por tenant com importação em lote via Excel.

### História 5.1: Backend — Tipos e Schema de Versionamento de Regras Fiscais

Como admin,
Quero que o sistema mantenha as versões de regras fiscais de forma estruturada no banco de dados,
Para que eu possa ativar, deprecar e fazer rollback de versões com segurança e rastreabilidade completa.

**Critérios de Aceite:**

**Dado** que os tipos são criados
**Quando** verifico `functions/src/types/fiscalRules.ts`
**Então** contém a interface `FiscalRuleVersion` com os campos: `id`, `tenantId`, `model: '55' | '57'`, `version: string`, `active: boolean`, `deprecated: boolean`, `appliedCount: number`, `createdAt: Timestamp`, `deprecatedAt?: Timestamp`, `rollbackReason?: string`

**Dado** que os tipos frontend são criados
**Quando** verifico `hosting/src/types/fiscalRules.ts`
**Então** contém a mesma interface `FiscalRuleVersion` compatível com o schema do Firestore

**Dado** que o schema Firestore é definido
**Quando** uma versão de regra é persistida
**Então** o path é `/tenants/{tenantId}/rules/{model}/versions/{versionId}` criado via `tenantCollection()` helpers
**E** apenas um documento com `active: true` pode existir por combinação `{tenantId}/{model}` — invariante garantida por `FiscalRulesService`

**Dado** que os tipos de tax code override são criados
**Quando** verifico `functions/src/types/taxCodeOverride.ts`
**Então** contém: `originalCode: string`, `customCode: string`, `description?: string`, `updatedAt: Timestamp`, `updatedBy: string`
**E** o path Firestore é `/tenants/{tenantId}/taxCodeOverrides/{originalCode}` (originalCode = document ID)

---

### História 5.2: Backend — Callable e Serviço de Gestão de Versões de Regras Fiscais

Como admin,
Quero que o sistema controle versões das regras de mapeamento fiscal com ativação exclusiva e rollback auditado,
Para que mudanças nas regras sejam rastreáveis e reversíveis sem perda de histórico.

**Critérios de Aceite:**

**Dado** que a callable `manageFiscalRules` é invocada com action "create"
**Quando** uma nova versão é criada
**Então** ela é salva em `/tenants/{tenantId}/rules/{model}/versions/{versionId}` com `active: false` por padrão
**E** `AuditLogger.logAdminAction({ action: 'create-fiscal-rule', tenantId, performedBy, after, timestamp })` é registrado

**Dado** que a callable é invocada com action "activate" para uma versão específica
**Quando** a ativação é executada por `FiscalRulesService`
**Então** a versão atualmente ativa do mesmo modelo é desativada (`active: false`) em batch com a nova ativação (`active: true`)
**E** somente uma versão fica com `active: true` por `{tenantId}/{model}` após a operação

**Dado** que a callable é invocada com action "deprecate"
**Quando** uma versão é deprecada
**Então** `deprecated: true` e `deprecatedAt: Timestamp` são definidos
**E** versão deprecada não pode ser ativada sem antes ser "undeprecated" pelo admin

**Dado** que a callable é invocada com action "rollback" com `rollbackReason` preenchido
**Quando** o rollback é executado
**Então** a versão anterior (a mais recente não-deprecada antes da atual) é ativada
**E** `rollbackReason` é salvo na versão que foi desativada
**E** a operação completa é registrada via `AuditLogger.logAdminAction`

**Dado** que uma integração é processada
**Quando** o pipeline de mapeamento aplica as regras
**Então** a versão ativa no momento é identificada por `FiscalRulesService.getActiveVersion(tenantId, model)`
**E** o campo `mappingRuleVersion` do log de integração é preenchido com o `id` dessa versão (RF-06.6 e RF-07.4)

**Dado** que o histórico de versões é consultado
**Quando** `FiscalRulesService.listVersions(tenantId, model)` é chamado
**Então** retorna todas as versões em ordem decrescente de criação — incluindo ativas, inativas e deprecadas (RF-07.6)

---

### História 5.3: Backend — Pipeline de Mapeamento Configurável e Tax Code Overrides por Tenant

Como admin,
Quero controlar quais plugins de mapeamento estão ativos por modelo e definir substituições de códigos fiscais para cada cliente,
Para que o pipeline de conversão seja adaptável às particularidades de cada tenant.

**Critérios de Aceite:**

**Dado** que a callable `manageTaxCodeOverrides` é invocada com action "upsert"
**Quando** um override é salvo
**Então** o documento em `/tenants/{tenantId}/taxCodeOverrides/{originalCode}` é criado ou atualizado via `tenantDoc()` helper
**E** `updatedAt` e `updatedBy` são sempre definidos
**E** `AuditLogger.logAdminAction({ action: 'upsert-tax-code-override', tenantId, performedBy, before?, after, timestamp })` é registrado

**Dado** que a callable é invocada com action "bulk-import" com array de overrides (via parse de Excel no frontend)
**Quando** os overrides são persistidos
**Então** operações são agrupadas em batches de no máximo 500 para respeitar o limite do Firestore
**E** o resultado retorna: `{ total, created, updated, errors[] }` para feedback ao admin

**Dado** que a callable é invocada com action "delete" para um `originalCode`
**Quando** o override é removido
**Então** o documento é deletado do Firestore e a auditoria é registrada

**Dado** que o pipeline de mapeamento é executado para uma integração
**Quando** `tenantTaxCodeService.applyOverrides(tenantId, jsonPayload)` é chamado
**Então** cada `originalCode` no payload que tiver override no Firestore é substituído pelo `customCode` correspondente
**E** códigos sem override passam inalterados

**Dado** que admins precisam configurar plugins do pipeline (RF-06.2/6.3)
**Quando** a implementação é revisada
**Então** o mecanismo de registro de plugins (code-side vs Firestore) é definido e documentado em `mappingPipelineManager.ts` como comentário de design — resolução do gap identificado na arquitetura

---

### História 5.4: Interface — Gestão de Versões de Regras Fiscais

Como admin,
Quero gerenciar visualmente as versões de regras de mapeamento por modelo,
Para que eu possa ativar, deprecar ou fazer rollback sem precisar acessar o backend diretamente.

**Critérios de Aceite:**

**Dado** que sou admin em `/settings/fiscal-rules`
**Quando** a página carrega
**Então** vejo duas seções lado a lado (ou abas): "NF-e Modelo 55" e "CT-e Modelo 57"
**E** cada seção lista as versões disponíveis com: id, status (ativo/inativo/deprecado), `appliedCount`, data de criação

**Dado** que visualizo a versão ativa
**Quando** ela é destacada
**Então** possui indicação visual clara de "Versão Ativa" (badge verde ou similar com semântica própria — não reutiliza cor de status de integração)

**Dado** que clico em "Ativar" em uma versão inativa
**Quando** confirmo
**Então** a callable `manageFiscalRules` é invocada com action "activate"
**E** a versão anterior perde o destaque de ativa imediatamente na interface

**Dado** que clico em "Deprecar" em uma versão
**Quando** confirmo
**Então** a callable é chamada com action "deprecate"
**E** a versão recebe badge visual de "Deprecada" e não pode ser ativada diretamente pela UI

**Dado** que clico em "Rollback"
**Quando** o diálogo abre
**Então** um campo de texto obrigatório "Motivo do rollback" está presente
**E** o botão "Confirmar Rollback" só fica habilitado após preenchimento do motivo
**E** ao confirmar, `manageFiscalRules` é chamado com action "rollback" e `rollbackReason`

**Dado** que não sou admin
**Quando** navego para `/settings/fiscal-rules`
**Então** sou redirecionado para o Dashboard

---

### História 5.5: Interface — Tax Code Overrides com Importação em Lote via Excel

Como admin,
Quero gerenciar overrides de códigos fiscais por tenant e importá-los em lote via planilha,
Para que eu configure as particularidades de cada cliente sem precisar fazer edições manuais uma a uma.

**Critérios de Aceite:**

**Dado** que sou admin em `/settings/tax-codes`
**Quando** a página carrega
**Então** vejo a tabela de overrides do tenant ativo com colunas: Código Original, Código Customizado, Descrição, Última atualização, Usuário que atualizou

**Dado** que a tabela tem dados
**Quando** visualizo os códigos fiscais
**Então** eles são exibidos em fonte `font-mono` para facilitar leitura visual

**Dado** que clico em uma linha para editar inline
**Quando** altero `customCode` ou `description` e confirmo
**Então** `manageTaxCodeOverrides` callable é chamado com action "upsert" para aquele `originalCode`
**E** a linha reflete o valor atualizado imediatamente

**Dado** que clico em "Importar via Excel"
**Quando** o painel de importação abre
**Então** vejo uma zona de drag-and-drop ou clique para selecionar arquivo `.xlsx`
**E** o arquivo é parseado no frontend para extrair pares `originalCode → customCode`
**E** o resultado do parse mostra um preview: "X overrides encontrados" antes de confirmar

**Dado** que confirmo a importação
**Quando** a callable é chamada com action "bulk-import"
**Então** o resultado exibido mostra: "X criados · Y atualizados" — ou mensagem de erro específica se algum falhar
**E** a tabela é atualizada automaticamente com os novos overrides

**Dado** que clico em "Excluir" em um override
**Quando** confirmo no diálogo
**Então** `manageTaxCodeOverrides` callable é chamado com action "delete"
**E** a linha desaparece da tabela

---

## Épico 6: Retenção e Ciclo de Vida de Dados

Admins configuram a política de retenção de dados por tenant. Documentos expirados são removidos automaticamente pelo Firestore TTL. Admins podem acionar limpeza manual quando necessário.

### História 6.1: Backend — Serviço de Retenção e Campo expiresAt em Documentos de Log

Como desenvolvedor implementando a camada de dados,
Quero criar o `RetentionService` e tornar o cálculo de `expiresAt` configurável por tenant,
Para que a política de retenção seja ajustável sem deploy e o Firestore TTL cuide da expiração automaticamente.

**Critérios de Aceite:**

**Dado** que o serviço `RetentionService` é criado em `functions/src/services/retentionService.ts`
**Quando** `RetentionService.calculateExpiresAt(tenantId)` é chamado
**Então** lê `retentionDays` de `/tenants/{tenantId}/config` via `tenantDoc()` helper
**E** retorna `Timestamp` equivalente a `now + retentionDays * 24h`
**E** se `retentionDays` não estiver configurado, usa um valor padrão definido no serviço (ex: 90 dias)

**Dado** que o serviço `RetentionService` é implementado
**Quando** qualquer novo documento de log de integração é criado a partir deste ponto
**Então** o campo `expiresAt` passa a ser calculado via `RetentionService.calculateExpiresAt(tenantId)` — substituindo o valor padrão hardcoded da história 3.1
**E** nenhum log de integração pode ser criado sem `expiresAt`

**Dado** que qualquer novo documento de log de auditoria é criado
**Quando** o documento é montado
**Então** também contém `expiresAt` calculado da mesma forma

**Dado** que o TTL nativo do Firestore precisa ser configurado
**Quando** o deploy da feature é feito
**Então** o desenvolvedor deve configurar a política de TTL no Firebase Console apontando para o campo `expiresAt` na coleção `integrationLogs` e `auditLogs` antes do primeiro documento com `expiresAt` ser criado em produção

---

### História 6.2: Backend — Callables de Política de Retenção e Limpeza Manual

Como admin,
Quero poder configurar a política de retenção de dados por tenant e acionar uma limpeza manual quando necessário,
Para que eu tenha controle sobre o ciclo de vida dos dados sem precisar acessar o Firestore diretamente.

**Critérios de Aceite:**

**Dado** que a callable `setRetentionPolicy` é invocada com `{ tenantId, retentionDays }`
**Quando** ela executa
**Então** `requireTenantAccess(tenantId, request.auth)` e verificação de `role: 'admin'` são realizados
**E** `retentionDays` é salvo em `/tenants/{tenantId}/config` via `tenantDoc()` helper
**E** `AuditLogger.logAdminAction({ action: 'set-retention-policy', tenantId, performedBy, before, after, timestamp })` é registrado
**E** documentos já existentes com `expiresAt` anterior não são retroativamente atualizados

**Dado** que a callable `triggerManualCleanup` é invocada com `{ tenantId }`
**Quando** ela executa
**Então** `requireTenantAccess` e verificação de admin são realizados
**E** todos os documentos em `integrationLogs` e `auditLogs` com `expiresAt < now()` são deletados em batches de 500
**E** a operação retorna `{ deletedCount: number }` para feedback ao admin
**E** `AuditLogger.logAdminAction({ action: 'manual-cleanup', tenantId, performedBy, deletedCount, timestamp })` é registrado

**Dado** que `triggerManualCleanup` tenta deletar mais de 500 documentos
**Quando** processa os deletes
**Então** usa batches de exatamente 500 operações com `await batch.commit()` entre cada batch — nunca ultrapassa o limite do Firestore

**Dado** que a callable é chamada por um não-admin
**Quando** a verificação de papel falha
**Então** `HttpsError('permission-denied', 'Apenas administradores podem executar esta operação.')` é retornado

---

### História 6.3: Interface de Configurações de Retenção de Dados

Como admin,
Quero configurar a política de retenção de dados de cada tenant e acionar limpeza manual diretamente pela interface,
Para que eu gerencie o ciclo de vida dos dados sem precisar de acesso técnico ao backend.

**Critérios de Aceite:**

**Dado** que sou admin em `/settings/retention`
**Quando** a página carrega
**Então** vejo o valor atual de `retentionDays` configurado para o tenant ativo em um campo numérico editável
**E** vejo um resumo da política: "Dados expiram após X dias. Próxima limpeza automática: pelo Firestore TTL."

**Dado** que altero o valor de `retentionDays` e clico em "Salvar"
**Quando** a operação é concluída
**Então** `setRetentionPolicy` callable é invocada com o novo valor
**E** vejo toast: "Política de retenção atualizada com sucesso"

**Dado** que clico em "Executar Limpeza Manual"
**Quando** o diálogo de confirmação abre
**Então** o texto descreve explicitamente: "Todos os dados expirados do tenant [nome] serão removidos permanentemente. Esta ação não pode ser desfeita."
**E** o botão de confirmação usa estilo `button-danger`

**Dado** que confirmo a limpeza manual
**Quando** a callable `triggerManualCleanup` retorna
**Então** vejo toast com o resultado: "Limpeza concluída. X documentos removidos."
**E** se `deletedCount` for 0, o toast informa: "Nenhum dado expirado encontrado."

**Dado** que não sou admin
**Quando** navego para `/settings/retention`
**Então** sou redirecionado para o Dashboard
