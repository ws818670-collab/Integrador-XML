---
baseline_commit: "a89c2f6"
---

# História 4.3: Log de Auditoria de Ações Administrativas e Acesso Centralizado pelo Admin

**Épico:** 4 — Monitoramento em Tempo Real e Auditoria
**Status:** review

## Story

Como admin,
Quero que todas as ações administrativas sejam registradas automaticamente e que eu possa acessar logs de todos os tenants de forma centralizada,
Para que haja rastreabilidade completa e eu possa investigar qualquer incidente sem depender de logs externos.

## Acceptance Criteria

1. `AuditLogger.logAdminAction({ action, tenantId, performedBy: uid, before?, after?, timestamp })` existe em `auditLogger.ts` e registra em `/tenants/{tenantId}/auditLogs/{logId}` via `tenantCollection()`
2. `logAdminAction()` é chamado nas callables admin: `updateTenant`, `linkUserToClientsCallable`, `createUserSecurely`, `saveCredentialsSecurely`, `deleteCredentialsSecurely`
3. Transições de estado já auditadas via `logStateTransition()` permanecem intactas (não quebrar)
4. Admin acessando `/logs` vê integrações de TODOS os tenants via `collectionGroup('integration_logs')` — não apenas o selecionado no topbar
5. Tabela de logs em modo admin exibe coluna adicional "Tenant" com nome do tenant de origem
6. Operadores (não admin) continuam vendo apenas logs dos tenants que têm acesso — sem coluna Tenant se apenas um tenant acessível
7. Cada documento em `auditLogs` contém: `action`, `tenantId`, `performedBy` (uid), `timestamp`, `before?`, `after?`
8. `tenantId?: string` adicionado à interface `IntegrationLog` no frontend
9. Firestore rules permitem admin ler `collectionGroup('integration_logs')` (já suportado pela regra existente `isTenantMember → isAdmin()`)

## Tasks / Subtasks

- [x] Task 1: Backend — adicionar `logAdminAction()` a `auditLogger.ts` (AC: 1, 7)
  - [x] Adicionar interface `AdminActionLog` com campos `action`, `tenantId`, `performedBy`, `timestamp`, `before?`, `after?`
  - [x] Implementar `static async logAdminAction(params)` que escreve em `tenantCollection(tenantId, 'auditLogs')` via `tenantCollection()`
  - [x] Importar `tenantCollection` de `'../services/tenantAccess'` no arquivo
  - [x] Não alterar métodos existentes (`log`, `logStateTransition`, etc.) — backward compat obrigatório

- [x] Task 2: Backend — chamar `logAdminAction()` nas callables admin (AC: 2)
  - [x] `updateTenant.ts`: substituir chamada atual `AuditLogger.log('update-tenant', ...)` por `logAdminAction({ action: 'update-tenant', tenantId, performedBy: uid, before, after })`
  - [x] `linkUserToClientsCallable.ts`: adicionar `logAdminAction({ action: 'link-user-to-clients', tenantId: clientIds[0] ?? '', performedBy: uid, after: { userId, clientIds } })` após sucesso
  - [x] `createUserSecurely.ts`: adicionar `logAdminAction({ action: 'create-user', tenantId: '', performedBy: uid, after: { email, role, clientIds } })` após a chamada existente `logUserCreated()`; usar tenantId vazio string quando não aplicável
  - [x] `saveCredentialsSecurely.ts`: adicionar `logAdminAction({ action: 'save-credentials', tenantId, performedBy: uid, after: { environment, clientId } })` após chamada existente `logCredentialsSaved()`
  - [x] `deleteCredentialsSecurely.ts`: ler arquivo e adicionar `logAdminAction()` se não existir audit; verificar antes de alterar

- [x] Task 3: Frontend — estender `IntegrationLog` e criar hook admin (AC: 4, 8, 9)
  - [x] Adicionar `tenantId?: string` à interface `IntegrationLog` em `hosting/src/services/xmlService.ts`
  - [x] Criar `hosting/src/hooks/useAdminLogs.ts` com hook `useAdminLogs(enabled, setLogs, setError, setLoading)` usando `collectionGroup(firestore, 'integration_logs')`
  - [x] No hook, extrair `tenantId` via `doc.ref.parent.parent?.id ?? ''` quando não presente no doc.data()
  - [x] Exportar em `hosting/src/hooks/index.ts`

- [x] Task 4: Frontend — integrar `useAdminLogs` no AppProvider (AC: 4)
  - [x] Em `AppProvider.tsx`, definir `const isAdmin = state.auth.userProfile?.role === 'admin'` antes das chamadas de hook
  - [x] Criar 3 callbacks `_setAdminLogs`, `_setAdminLogsError`, `_setAdminLogsLoading` com `useCallback` antes do hook
  - [x] Chamar `useAdminLogs(isAdmin, _setAdminLogs, _setAdminLogsError, _setAdminLogsLoading)` — ANTES da definição do objeto `actions`
  - [x] Chamar `useIntegrationLogs(isAdmin ? null : state.clients.selectedId, ...)` — passa `null` quando admin (desabilita listener de tenant único)
  - [x] Atenção à ordem dos hooks: todos os `useCallback` antes dos `useEffect`/hooks personalizados

- [x] Task 5: Frontend — coluna Tenant em `LogsPage` e `LogsList` (AC: 5, 6)
  - [x] Em `LogsPage.tsx`: importar `useAuth`; derivar `const isAdmin = userProfile?.role === 'admin'`; passar `showTenantColumn={isAdmin}` para `LogsList`
  - [x] Em `LogsList.tsx`: aceitar prop `showTenantColumn?: boolean`; importar `useClients` para lookup de nome; quando `showTenantColumn`, adicionar coluna "Tenant" (80px) à grid e exibir `clientName || tenantId.slice(0,8)` na linha
  - [x] Grid deve ser: `[30px] [118px] [78px] [1fr] [showTenantColumn ? 80px : 0] [112px]` — adaptando o template existente

- [x] Task 6: Build check (AC: todos)
  - [x] `npx tsc --noEmit` na pasta `hosting/` — zero erros
  - [x] `npx tsc --noEmit` na pasta `functions/` — zero erros (ou verificar script existente)

## Dev Notes

### Estado Atual do AuditLogger (backend)

Arquivo: `functions/src/services/auditLogger.ts`

**Métodos existentes (NÃO alterar):**
- `static async log(action, userId, details, request?, tenantId?, environment?)` — método genérico, escreve em `audit_logs` root + `tenants/{tenantId}/audit_logs`
- `logStateTransition(tenantId, userId, integrationId, fromState, toState, message?, request?, environment?)` — já usado em `processXMLDirect.ts`, `reprocessXML.ts`, `processPollingTask.ts`
- `logCredentialsSaved`, `logUserCreated`, `logProductionExecution`, etc. — métodos específicos legados

**Problema de path**: os métodos existentes escrevem em `audit_logs` (snake_case) e `tenants/{id}/audit_logs`. A AC da história especifica `auditLogs` (camelCase) via `tenantCollection()`. O novo método `logAdminAction()` deve usar o path correto sem alterar os existentes.

**Import necessário** (adicionar no topo de `auditLogger.ts`):
```typescript
import { tenantCollection } from './tenantAccess';
```

**Implementação de `logAdminAction`:**
```typescript
static async logAdminAction(params: {
  action: string;
  tenantId: string;
  performedBy: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  timestamp?: admin.firestore.Timestamp;
}): Promise<void> {
  try {
    const entry = {
      action: params.action,
      tenantId: params.tenantId,
      performedBy: params.performedBy,
      timestamp: params.timestamp ?? admin.firestore.Timestamp.now(),
      ...(params.before ? { before: removeUndefinedRecursive(params.before) } : {}),
      ...(params.after  ? { after:  removeUndefinedRecursive(params.after)  } : {}),
    };
    if (params.tenantId) {
      await tenantCollection(params.tenantId, 'auditLogs').add(entry);
    }
    await getDb().collection('audit_logs').add({ ...entry, userId: params.performedBy });
    console.log(`📋 AUDIT ADMIN: ${params.action} por ${params.performedBy}`);
  } catch (error) {
    console.error('❌ Erro ao registrar auditoria admin:', error);
  }
}
```

### Callables Admin — Estado Atual

**`updateTenant.ts`** (path: `functions/src/callables/updateTenant.ts`):
- Linha 81: `await AuditLogger.log('update-tenant', request.auth.uid, { before, after: updateData }, request, data.tenantId);`
- **Ação**: Substituir por `logAdminAction({ action: 'update-tenant', tenantId: data.tenantId, performedBy: request.auth.uid, before, after: updateData })`
- Remover a chamada antiga `AuditLogger.log()` para evitar duplicação

**`linkUserToClientsCallable.ts`** (path: `functions/src/callables/linkUserToClientsCallable.ts`):
- Verificar se já tem audit — ler arquivo linha ~70+ para ver o que há após a operação de update
- Adicionar `logAdminAction()` após sucesso se não existir

**`createUserSecurely.ts`** (path: `functions/src/callables/createUserSecurely.ts`):
- Linha 79: já tem `AuditLogger.logUserCreated(...)` — MANTER
- Adicionar `logAdminAction()` DEPOIS da chamada existente
- `tenantId` não existe nesta operação — usar `''` (string vazia)

**`saveCredentialsSecurely.ts`** (path: `functions/src/callables/saveCredentialsSecurely.ts`):
- Já tem `logCredentialsSaved()` — MANTER
- Adicionar `logAdminAction()` DEPOIS, com `after: { environment, clientId }`

**`deleteCredentialsSecurely.ts`**:
- Ler o arquivo antes de modificar — verificar o que já existe

### Regras Firestore — por que collectionGroup funciona para admin

Regra atual em `firestore.rules` (linha ~114):
```
match /integration_logs/{logId} {
  allow read: if isTenantMember(tenantId) && (isAdmin() || ...);
```

Onde `isTenantMember(tenantId)` inclui `isAdmin()`. Como admin passa `isTenantMember` para QUALQUER `tenantId`, o `collectionGroup('integration_logs')` retorna docs de todos os tenants para admin. **Não é necessário alterar o `firestore.rules`.**

### useAdminLogs Hook — Implementação

Arquivo a criar: `hosting/src/hooks/useAdminLogs.ts`

```typescript
import { useEffect } from 'react';
import { collectionGroup, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import type { IntegrationLog } from '../services/xmlService';

function normalizeDateField(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

export function useAdminLogs(
  enabled: boolean,
  setIntegrationLogs: (logs: IntegrationLog[]) => void,
  setLogsError: (msg: string | null) => void,
  setLogsLoading: (loading: boolean) => void
) {
  useEffect(() => {
    if (!enabled) return;
    setLogsLoading(true);
    setLogsError(null);
    const q = query(
      collectionGroup(firestore, 'integration_logs'),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const logs = snapshot.docs.map((doc) => {
          const data = doc.data();
          const tenantId = (data['tenantId'] as string | undefined) ?? doc.ref.parent.parent?.id ?? '';
          return {
            ...data,
            id: doc.id,
            tenantId,
            createdAt: normalizeDateField(data['createdAt']),
            updatedAt: normalizeDateField(data['updatedAt']),
          } as IntegrationLog;
        });
        setIntegrationLogs(logs);
        setLogsLoading(false);
      },
      (error) => {
        setLogsError(error.message);
        setLogsLoading(false);
      }
    );
    return () => unsubscribe();
  }, [enabled]);
}
```

### AppProvider — Integração (Task 4)

Arquivo: `hosting/src/context/AppProvider.tsx`

**Adicionar import** no topo:
```typescript
import { useAdminLogs } from '../hooks/useAdminLogs';
```

**Ordem obrigatória** (hooks de contexto — antes do objeto `actions`):
```typescript
// Já existentes (verificar posição exata no arquivo):
const _setIntegrationLogs = useCallback(..., []);
const _setLogsError = useCallback(..., []);
const _setLogsLoading = useCallback(..., []);

// NOVO — isAdmin deve ser derivado do estado antes dos hooks
const isAdmin = state.auth.userProfile?.role === 'admin';

// Hook operador: desabilitado quando admin (null = no-op)
useIntegrationLogs(isAdmin ? null : state.clients.selectedId, _setIntegrationLogs, _setLogsError, _setLogsLoading);

// Hook admin: ativo apenas quando admin
useAdminLogs(isAdmin, _setIntegrationLogs, _setLogsError, _setLogsLoading);
```

**ATENÇÃO**: Ambos os hooks chamam `setIntegrationLogs`. Quando `isAdmin=true`:
- `useIntegrationLogs(null, ...)` executa `setIntegrationLogs([])` + `setLogsLoading(false)` (reset)
- `useAdminLogs(true, ...)` logo depois carrega todos os logs

Pode haver um breve flash de estado vazio — mas `isLogsLoading=true` cobre com skeleton rows. **Não tentar "resolver" isso com lógica extra**: o skeleton já é o tratamento correto.

### LogsList — Coluna Tenant (Task 5)

Arquivo: `hosting/src/components/LogsList.tsx`

**Props a adicionar:**
```typescript
interface LogsListProps {
  isLoading?: boolean;
  logs?: IntegrationLog[];
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  showTenantColumn?: boolean;  // NOVO
}
```

**Grid template** (condicional):
```typescript
const gridCols = showTenantColumn
  ? '30px 118px 78px 80px 1fr 112px'   // com Tenant
  : '30px 118px 78px 1fr 112px';        // sem Tenant (atual)
```

**Lookup de nome do tenant:**
```typescript
const { clients } = useClients();
const getTenantName = (id: string) =>
  clients.find(c => c.id === id)?.name ?? id.slice(0, 8);
```

**Header adicional** (quando `showTenantColumn`):
```tsx
<div>Tenant</div>
```

**Coluna na linha** (quando `showTenantColumn`):
```tsx
<div style={{ fontSize: '11px', color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
  {getTenantName(log.tenantId ?? '')}
</div>
```

Nas skeleton rows: adicionar um div de skeleton extra quando `showTenantColumn`.

### LogsPage — Passagem da prop (Task 5)

Arquivo: `hosting/src/pages/LogsPage.tsx`

```typescript
import { useAuth } from '../context';
// ...
const { userProfile } = useAuth();
const isAdmin = userProfile?.role === 'admin';
// ...
<LogsList
  logs={filteredLogs}
  isLoading={isLogsLoading}
  selectedIds={selectedLogIds}
  onSelectionChange={setSelectedLogIds}
  showTenantColumn={isAdmin}
/>
```

### Imports Firebase no useAdminLogs

`collectionGroup` é exportado de `firebase/firestore`. Verificar que a versão do Firebase SDK (modular v9+) está sendo usada — o projeto já usa SDK modular (conforme `useIntegrationLogs.ts` que importa `collection`, `query`, `onSnapshot` de `firebase/firestore`).

### Não fazer

- **NÃO** alterar `logStateTransition()`, `log()`, ou qualquer método existente do `AuditLogger`
- **NÃO** migrar docs existentes de `audit_logs` para `auditLogs`
- **NÃO** adicionar filtro de Tenant na `LogsPage` (não faz parte das ACs desta história)
- **NÃO** modificar `firestore.rules` (não necessário)
- **NÃO** criar collectionGroup index no Firestore — se a query falhar por falta de índice, a mensagem de erro do Firebase inclui o link de criação; documentar no Completion Notes

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

### Completion Notes List

- `AuditLogger.logAdminAction()` adicionado com interface `AdminActionLog`; escreve em `auditLogs` (camelCase) via `tenantCollection()` + `audit_logs` root para backward compat
- Métodos existentes intocados (`log`, `logStateTransition`, etc.)
- Wired em 5 callables: `updateTenant` (substituiu `AuditLogger.log`), `linkUserToClientsCallable` (adicionado ao lado de `AuditLogger.log`), `createUserSecurely` (ao lado de `logUserCreated`), `saveCredentialsSecurely` (ao lado de `logCredentialsSaved`), `deleteCredentialsSecurely` (ao lado de `AuditLogger.log`)
- `tenantId?: string` adicionado a `IntegrationLog` frontend
- `useAdminLogs` hook criado: usa `collectionGroup(firestore, 'integration_logs')` com limit 500, extrai `tenantId` de `doc.ref.parent.parent?.id`
- `AppProvider` agora chama `useAdminLogs(isAdmin, ...)` e `useIntegrationLogs(isAdmin ? null : selectedId, ...)` — admin vê todos os tenants, operador vê apenas o selecionado
- `LogsList` aceita prop `showTenantColumn` — grid adapta-se e mostra coluna "Tenant" com nome do tenant via `useClients().clients`
- `LogsPage` passa `showTenantColumn={isAdmin}` para `LogsList`
- `npx tsc --noEmit` zero erros em hosting/ e functions/

### File List

- `functions/src/services/auditLogger.ts` — adicionar `logAdminAction()`
- `functions/src/callables/updateTenant.ts` — substituir `AuditLogger.log()` por `logAdminAction()`
- `functions/src/callables/linkUserToClientsCallable.ts` — adicionar `logAdminAction()`
- `functions/src/callables/createUserSecurely.ts` — adicionar `logAdminAction()` após `logUserCreated()`
- `functions/src/callables/saveCredentialsSecurely.ts` — adicionar `logAdminAction()` após `logCredentialsSaved()`
- `functions/src/callables/deleteCredentialsSecurely.ts` — adicionar `logAdminAction()`
- `hosting/src/services/xmlService.ts` — adicionar `tenantId?: string` a `IntegrationLog`
- `hosting/src/hooks/useAdminLogs.ts` — CRIAR hook com collectionGroup
- `hosting/src/hooks/index.ts` — exportar `useAdminLogs`
- `hosting/src/context/AppProvider.tsx` — integrar `useAdminLogs`
- `hosting/src/pages/LogsPage.tsx` — passar `showTenantColumn={isAdmin}`
- `hosting/src/components/LogsList.tsx` — aceitar e renderizar coluna Tenant

## Change Log

- 2026-06-11: Story criada com análise completa de código existente (auditLogger, stateManager, callables admin, AppProvider, LogsList)
