---
baseline_commit: 95656bf86a43150798c870ac4ecb696527652cfc
---

# História 4.1: Hook de Integração em Tempo Real — useIntegrationLogs com onSnapshot

**Épico:** 4 — Monitoramento em Tempo Real e Auditoria
**Status:** review

## Story

Como operador ou admin,
Quero que a interface reflita automaticamente as mudanças de status das integrações sem precisar recarregar a página,
Para que eu acompanhe o progresso em tempo real sem nenhuma ação manual.

## Acceptance Criteria

1. Hook `useIntegrationLogs(tenantId)` existe em `hooks/useIntegrationLogs.ts` — nunca inlined em componente
2. `onSnapshot` configurado na coleção `integration_logs` do tenant ativo, query ordenada por `createdAt desc`, limit 200
3. A cada snapshot, `state.logs.integrationLogs` é atualizado via `actions.setIntegrationLogs(logs)`
4. Cleanup: `unsubscribe()` chamado no `useEffect return` — sem memory leaks
5. Erro de permissão ou rede propagado para `state.logs.logsError` via action `setLogsError`
6. Ao mudar `tenantId`, listener anterior é cancelado automaticamente e novo listener configurado
7. Hook integrado no `AppProvider.tsx` — substitui o `useEffect` existente que chama `fetchIntegrationLogs`
8. `logsError: string | null` e `isLogsLoading: boolean` adicionados ao `GlobalAppState.logs` e ao `useLogs()`
9. Build TypeScript sem erros (`npx tsc --noEmit` na pasta `hosting/`)

## Tasks / Subtasks

- [x] Task 1: Adicionar `logsError` e `isLogsLoading` ao GlobalAppState
  - [x] Em `AppProvider.tsx`: adicionar `logsError: string | null` e `isLogsLoading: boolean` ao tipo `GlobalAppState['logs']` e ao valor inicial
  - [x] Em `AppProvider.tsx`: adicionar action `setLogsError(msg: string | null)` e `setLogsLoading(loading: boolean)`
  - [x] Em `useAppHooks.ts`: expor `logsError` e `isLogsLoading` no retorno de `useLogs()`

- [x] Task 2: Criar `hooks/useIntegrationLogs.ts`
  - [x] Importar `onSnapshot`, `query`, `collection`, `orderBy`, `limit` de `firebase/firestore`
  - [x] Importar `firestore` de `../firebase-config`
  - [x] Aceitar `tenantId: string | null` + 3 callbacks como parâmetros (sem `useApp` — evita dependência circular)
  - [x] `useEffect` com dep `[tenantId]`: se `!tenantId`, chamar `setLogsLoading(false)` e return sem assinar
  - [x] Chamar `setLogsLoading(true)` antes de assinar
  - [x] Listener `onSnapshot`: mapear docs para `IntegrationLog` com `normalizeDateField` inline, chamar callbacks
  - [x] Callback de erro: `setLogsError(error.message)` e `setLogsLoading(false)`
  - [x] Return: `() => unsubscribe()`
  - [x] Exportar no `hooks/index.ts`

- [x] Task 3: Integrar hook no `AppProvider.tsx`
  - [x] Remover o `useEffect` de log-loading (linhas ~517–607) que chama `fetchIntegrationLogs`
  - [x] Definir 3 `useCallback` estáveis `_setIntegrationLogs`, `_setLogsError`, `_setLogsLoading` antes da chamada
  - [x] Chamar `useIntegrationLogs(state.clients.selectedId, ...)` com os 3 callbacks
  - [x] Actions `setIntegrationLogs`, `setLogsError`, `setLogsLoading` reutilizam os callbacks já definidos
  - [x] `refreshLogs` mantido (chamado por LogsPage manualmente)

- [x] Task 4: Verificação de build
  - [x] `npx tsc --noEmit` na pasta `hosting/` — zero erros

## Dev Notes

### Firebase — Importações Corretas

O arquivo de inicialização Firebase do frontend é `hosting/src/firebase-config.ts`. Ele exporta:
```typescript
export const firestore = getFirestore(app);
```

Usar `firestore` (não `db`) nas importações do hook:
```typescript
import { firestore } from '../firebase-config';
```

### Coleção Firestore — Nome Real

A coleção real no Firestore é `integration_logs` (snake_case) — padrão usado pelo backend em todos os callables das Stories 3.x. O épico menciona `integrationLogs` mas o backend usa `integration_logs`.

Path no frontend: `collection(firestore, `tenants/${tenantId}/integration_logs`)`

### GlobalAppState.logs — Estado Atual

Estrutura atual (antes desta story):
```typescript
logs: {
  integrationLogs: IntegrationLog[];
  selectedLogId: string | null;
  productionConfirmOpen: boolean;
  productionConfirmData: { ... } | null;
}
```

Adicionar nesta story:
```typescript
logs: {
  // ... campos existentes ...
  isLogsLoading: boolean;    // true durante primeiro snapshot; false após receber dados
  logsError: string | null;  // mensagem de erro do onSnapshot
}
```

Valor inicial: `isLogsLoading: true, logsError: null`

### Actions — Padrão do Projeto

Todas as actions em `AppProvider.tsx` usam `useCallback` + `setState` com spread. Seguir o mesmo padrão:
```typescript
setLogsError: useCallback(
  (msg) => setState((prev) => ({ ...prev, logs: { ...prev.logs, logsError: msg } })),
  []
),
setLogsLoading: useCallback(
  (loading) => setState((prev) => ({ ...prev, logs: { ...prev.logs, isLogsLoading: loading } })),
  []
),
```

Adicionar as assinaturas no tipo `AppContextType['actions']`:
```typescript
setLogsError: (msg: string | null) => void;
setLogsLoading: (loading: boolean) => void;
```

### Hook — Padrão onSnapshot

```typescript
// hooks/useIntegrationLogs.ts
import { useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import { useApp } from '../context';
import { normalizeDateField } from '../services/xmlService'; // ou replicar a função

export function useIntegrationLogs(tenantId: string | null) {
  const { actions } = useApp();

  useEffect(() => {
    if (!tenantId) {
      actions.setIntegrationLogs([]);
      actions.setLogsLoading(false);
      return;
    }

    actions.setLogsLoading(true);
    actions.setLogsError(null);

    const q = query(
      collection(firestore, `tenants/${tenantId}/integration_logs`),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const logs = snapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            ...data,
            id: doc.id,
            createdAt: normalizeDateField(data.createdAt),
            updatedAt: normalizeDateField(data.updatedAt),
          };
        });
        actions.setIntegrationLogs(logs as IntegrationLog[]);
        actions.setLogsLoading(false);
      },
      (error) => {
        actions.setLogsError(error.message);
        actions.setLogsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}
```

### normalizeDateField — Exportação

Verificar se `normalizeDateField` está exportada de `xmlService.ts`. Se não estiver, replicar a função no hook:
```typescript
function normalizeDateField(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  // Firestore Timestamp
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}
```

### AppProvider — useEffect a Remover

O `useEffect` nas linhas ~517–607 de `AppProvider.tsx` faz chamadas `fetchIntegrationLogs` e deve ser **removido** quando `useIntegrationLogs` for integrado. O hook substituirá completamente esse comportamento.

Após remover o useEffect, chamar o hook logo após os outros hooks do AppProvider:
```typescript
// Em AppProvider(), após os outros hooks/effects:
useIntegrationLogs(state.clients.selectedId);
```

### refreshLogs — Manter

A action `refreshLogs` em `AppProvider.tsx` (linhas ~833+) é chamada diretamente por `LogsPage.tsx`. **NÃO remover** `refreshLogs`. Com onSnapshot ativo, `refreshLogs` se torna redundante (o Firestore já atualiza em tempo real), mas removê-la quebraria `LogsPage`. Pode ser simplificada para apenas re-subscrever, mas o mais seguro é mantê-la como está.

### IntegrationLog — Status Real vs Interface

A interface `IntegrationLog` em `xmlService.ts` tem `status: 'pending' | 'processing' | 'success' | 'failed'` mas o Firestore real armazena `PENDING | PROCESSING | SENT | confirmed | rejected | FAILED | RETRYING`. O hook retorna os dados como estão no Firestore — não normalizar status (a UI já trata ambos os formatos, como visto no `DashboardPage.tsx`).

### Contexto AppContext vs AppProvider

- O tipo `AppContextType` está em `context/AppContext.tsx` — adicionar `setLogsError` e `setLogsLoading` aqui
- A implementação das actions está em `context/AppProvider.tsx` — implementar com `useCallback` aqui
- O `GlobalAppState` (tipo interno ao AppProvider) está no início de `AppProvider.tsx` — adicionar os campos aqui

## Dev Agent Record

### Completion Notes

- `useIntegrationLogs.ts` criado com `onSnapshot` + cleanup + error handling
- Hook aceita callbacks como parâmetros (evita dependência circular AppProvider ↔ useAppHooks)
- `normalizeDateField` replicado inline (função privada em xmlService.ts, não exportada)
- `GlobalAppState.logs` expandido: `isLogsLoading` + `logsError` + actions correspondentes
- `useEffect` de fetchIntegrationLogs removido do AppProvider — substituído pelo hook
- `useLogs()` em useAppHooks.ts expõe `isLogsLoading` e `logsError`
- Build: zero erros TypeScript

## File List

- `hosting/src/hooks/useIntegrationLogs.ts` — NOVO
- `hosting/src/hooks/index.ts` — export adicionado
- `hosting/src/context/AppProvider.tsx` — useEffect de fetch removido, hook integrado, actions adicionadas
- `hosting/src/context/AppContext.tsx` — setLogsError e setLogsLoading adicionados ao tipo
- `hosting/src/context/useAppHooks.ts` — useLogs() atualizado com logsError e isLogsLoading

## Change Log

- 2026-06-11: Story criada com contexto completo de código existente
- 2026-06-11: Implementada — onSnapshot ativo, GlobalAppState expandido, build ok
