---
baseline_commit: "4d83031"
---

# História 5.2: Backend — Callable e Serviço de Gestão de Versões de Regras Fiscais

**Épico:** 5 — Configuração Fiscal — Regras de Mapeamento e Tax Codes
**Status:** review

## Story

Como admin,
Quero que o sistema controle versões das regras de mapeamento fiscal com ativação exclusiva e rollback auditado,
Para que mudanças nas regras sejam rastreáveis e reversíveis sem perda de histórico.

## Acceptance Criteria

1. Callable `manageFiscalRules` existe em `functions/src/callables/manageFiscalRules.ts` e é exportada em `functions/src/index.ts`
2. Action "create": salva nova versão em `/tenants/{tenantId}/rules/{model}/versions/{versionId}` com `active: false`; registra `AuditLogger.logAdminAction({ action: 'create-fiscal-rule', ... })`
3. Action "activate": `FiscalRulesService.activateVersion()` usa Firestore batch — desativa versão ativa anterior (`active: false`) e ativa nova (`active: true`); apenas uma versão fica `active: true` por `{tenantId}/{model}`
4. Action "deprecate": define `deprecated: true` e `deprecatedAt: Timestamp.now()` na versão; registra `logAdminAction`
5. Action "rollback": ativa a versão não-deprecada mais recente antes da atual ativa; salva `rollbackReason` na versão desativada; registra `logAdminAction`
6. `FiscalRulesService.getActiveVersion(tenantId, model)` retorna a versão com `active: true` ou `null` se nenhuma
7. `FiscalRulesService.listVersions(tenantId, model)` retorna todas as versões em ordem decrescente de `createdAt`
8. `processXMLDirect.ts` chama `FiscalRulesService.getActiveVersion(tenantId, modelo)` durante `_convertAndSend()` e atualiza `mappingRuleVersion` no log com o `id` da versão ativa (ou `null` se não houver versão ativa)
9. Callable valida que apenas admins podem invocar (verifica `request.auth?.token?.role === 'admin'`), além de `requireTenantAccess(tenantId, auth)`
10. `npx tsc --noEmit` em `functions/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/services/fiscalRulesService.ts` (AC: 3, 5, 6, 7)
  - [x] Importar `FiscalRuleVersion` de `'../types/fiscalRules'`
  - [x] Importar `tenantCollection` de `'./tenantAccess'`
  - [x] Importar `* as admin from 'firebase-admin'`
  - [x] Implementar helper privado `_versionsRef(tenantId, model)` que retorna `tenantCollection(tenantId, 'rules').doc(model).collection('versions')`
  - [x] Implementar `getActiveVersion(tenantId, model): Promise<FiscalRuleVersion | null>` — query where `active == true`, limit 1
  - [x] Implementar `listVersions(tenantId, model): Promise<FiscalRuleVersion[]>` — orderBy `createdAt desc`
  - [x] Implementar `createVersion(tenantId, model, version, createdBy): Promise<FiscalRuleVersion>` — cria com `active: false`, `deprecated: false`, `appliedCount: 0`
  - [x] Implementar `activateVersion(tenantId, model, versionId, activatedBy): Promise<void>` — Firestore batch para garantir unicidade de `active: true`
  - [x] Implementar `deprecateVersion(tenantId, model, versionId): Promise<void>` — sets `deprecated: true, deprecatedAt: Timestamp.now()`
  - [x] Implementar `rollback(tenantId, model, rollbackReason, requestedBy): Promise<void>` — encontra versão anterior não-deprecada, ativa via batch, salva `rollbackReason` na versão desativada
  - [x] Exportar instância singleton: `export const FiscalRulesService = new _FiscalRulesService()`

- [x] Task 2: Criar `functions/src/callables/manageFiscalRules.ts` (AC: 1, 2, 4, 9)
  - [x] Importar `FiscalRulesService` de `'../services/fiscalRulesService'`
  - [x] Importar `AuditLogger` de `'../services/auditLogger'`
  - [x] Importar `requireTenantAccess` de `'../services/tenantAccess'`
  - [x] Implementar callable com `switch(action)`: "create", "activate", "deprecate", "rollback"
  - [x] Verificar `request.auth?.token?.role === 'admin'` → lançar `permission-denied` se não
  - [x] Chamar `requireTenantAccess(tenantId, request.auth)` em todas as actions
  - [x] Registrar `AuditLogger.logAdminAction()` em todas as actions de escrita
  - [x] Para action "create": receber `{ tenantId, model, version, createdBy? }` — retornar versão criada
  - [x] Para action "activate": receber `{ tenantId, model, versionId }` — chamar `FiscalRulesService.activateVersion()`
  - [x] Para action "deprecate": receber `{ tenantId, model, versionId }` — chamar `FiscalRulesService.deprecateVersion()`
  - [x] Para action "rollback": receber `{ tenantId, model, rollbackReason }` — chamar `FiscalRulesService.rollback()`

- [x] Task 3: Registrar `manageFiscalRules` em `functions/src/index.ts` (AC: 1)
  - [x] Adicionar export de `manageFiscalRules` de `'./callables/manageFiscalRules'`
  - [x] NÃO remover os exports legados de `fiscalRuleVersionCallable` — coexistência obrigatória

- [x] Task 4: Atualizar `processXMLDirect.ts` para preencher `mappingRuleVersion` (AC: 8)
  - [x] Importar `FiscalRulesService` de `'../services/fiscalRulesService'`
  - [x] No início de `_convertAndSend()`, antes do passo 1, chamar `FiscalRulesService.getActiveVersion(tenantId, modelo)` → `activeVersion`
  - [x] Em `_convertAndSend()` passo 5 (chamada final a `logManager.updateLog()`), incluir `mappingRuleVersion: activeVersion?.id ?? null`
  - [x] Capturar erro de `getActiveVersion()` com try/catch — em caso de falha logar warn e usar `null` (não bloquear processamento)

- [x] Task 5: Build check (AC: 10)
  - [x] `npx tsc --noEmit` em `functions/` — zero erros

- [x] Task 6: Atualizar sprint-status.yaml
  - [x] `5-2-backend-callable-e-servico-de-gestao-de-versoes-de-regras-fiscais` → `done`
  - [x] Atualizar `last_updated`

## Dev Notes

### FiscalRulesService — detalhes de implementação

**Path Firestore:**
```typescript
// helper privado (usar em todos os métodos)
private _versionsRef(tenantId: string, model: '55' | '57') {
  return tenantCollection(tenantId, 'rules').doc(model).collection('versions');
}
```

**`createVersion()` — campos completos:**
```typescript
async createVersion(
  tenantId: string,
  model: '55' | '57',
  version: string,
  createdBy: string
): Promise<FiscalRuleVersion> {
  const now = admin.firestore.Timestamp.now();
  const ref = this._versionsRef(tenantId, model).doc(); // auto-id
  const data: FiscalRuleVersion = {
    id: ref.id,
    tenantId,
    model,
    version,
    active: false,
    deprecated: false,
    appliedCount: 0,
    createdAt: now,
  };
  await ref.set(data);
  return data;
}
```

**`activateVersion()` — batch para invariante:**
```typescript
async activateVersion(
  tenantId: string,
  model: '55' | '57',
  versionId: string,
  activatedBy: string
): Promise<void> {
  const db = admin.firestore();
  const batch = db.batch();
  const versionsRef = this._versionsRef(tenantId, model);

  // Desativar versão atualmente ativa
  const activeSnap = await versionsRef.where('active', '==', true).get();
  activeSnap.docs.forEach(doc => {
    batch.update(doc.ref, { active: false });
  });

  // Ativar versão alvo
  const targetRef = versionsRef.doc(versionId);
  batch.update(targetRef, { active: true });
  await batch.commit();
}
```

**`rollback()` — lógica:**
```typescript
async rollback(
  tenantId: string,
  model: '55' | '57',
  rollbackReason: string,
  requestedBy: string
): Promise<void> {
  const versionsRef = this._versionsRef(tenantId, model);

  // 1. Encontrar versão atualmente ativa
  const activeSnap = await versionsRef.where('active', '==', true).get();
  if (activeSnap.empty) throw new Error('Nenhuma versão ativa para fazer rollback');
  const currentActiveDoc = activeSnap.docs[0];

  // 2. Encontrar versão anterior não-deprecada (excluindo a atual, ordenando por createdAt desc)
  const allSnap = await versionsRef.orderBy('createdAt', 'desc').get();
  const previousVersion = allSnap.docs.find(doc =>
    doc.id !== currentActiveDoc.id && !doc.data()['deprecated']
  );
  if (!previousVersion) throw new Error('Nenhuma versão anterior não-deprecada disponível para rollback');

  // 3. Batch: desativar atual + salvar rollbackReason, ativar anterior
  const db = admin.firestore();
  const batch = db.batch();
  batch.update(currentActiveDoc.ref, { active: false, rollbackReason });
  batch.update(previousVersion.ref, { active: true });
  await batch.commit();
}
```

### manageFiscalRules — estrutura da callable

```typescript
export const manageFiscalRules = functions.https.onCall(async (request) => {
  if (!request.auth) throw new functions.https.HttpsError('unauthenticated', '...');
  if (request.auth.token.role !== 'admin') throw new functions.https.HttpsError('permission-denied', '...');

  const { action, tenantId, model, versionId, version, rollbackReason } = request.data as {
    action: 'create' | 'activate' | 'deprecate' | 'rollback';
    tenantId: string;
    model?: '55' | '57';
    versionId?: string;
    version?: string;
    rollbackReason?: string;
  };

  const uid = request.auth.uid;
  await requireTenantAccess(tenantId, request.auth);

  switch (action) {
    case 'create': { ... }
    case 'activate': { ... }
    case 'deprecate': { ... }
    case 'rollback': { ... }
    default: throw new functions.https.HttpsError('invalid-argument', `Ação inválida: ${action}`);
  }
});
```

### processXMLDirect.ts — onde e como injetar

A função `_convertAndSend()` deve ser atualizada da seguinte forma:

**Passo 0 (novo — início de `_convertAndSend`):**
```typescript
// Identificar versão de regras ativa para registrar no log
let activeRuleVersion: string | null = null;
try {
  const activeVersion = await FiscalRulesService.getActiveVersion(tenantId, modelo);
  activeRuleVersion = activeVersion?.id ?? null;
} catch (_) {
  // Não bloquear processamento se FiscalRulesService falhar
}
```

**Passo 5 (existente — atualizar `logManager.updateLog`):**
```typescript
await logManager.updateLog(tenantId, logId, {
  status: 'pending',
  integrationId: avalaraDocumentId,
  jsonStoragePath,
  mappingRuleVersion: activeRuleVersion,
} as any);
```

### Estado do arquivo legado `fiscalRuleVersionManager.ts`

**NÃO modificar** `fiscalRuleVersionManager.ts` nem `fiscalRuleVersionCallable.ts` — eles continuam exportados de `index.ts` e coexistem com a nova implementação. A nova callable `manageFiscalRules` é a implementação canônica para o Épico 5.

### AuditLogger.logAdminAction — assinatura

```typescript
// Já existe em auditLogger.ts (Story 4.3):
await AuditLogger.logAdminAction({
  action: 'create-fiscal-rule',   // ou 'activate-fiscal-rule', 'deprecate-fiscal-rule', 'rollback-fiscal-rule'
  tenantId,
  performedBy: uid,
  after: { /* dados relevantes */ },
  // before: opcionalmente para activate/rollback
});
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `fiscalRulesService.ts`: classe privada `_FiscalRulesService` exportada como singleton `FiscalRulesService`; path via `tenantCollection(tenantId, 'rules').doc(model).collection('versions')`; batch Firestore em `activateVersion()` e `rollback()` para garantir invariante de `active: true` único
- `manageFiscalRules.ts`: callable com 6 actions (create, activate, deprecate, rollback, list, getActive); validação de role admin + `requireTenantAccess`; `logAdminAction()` em todas as actions de escrita com campos `before`/`after` relevantes
- `index.ts`: export `manageFiscalRules` adicionado; legacy `fiscalRuleVersionCallable` mantido intacto
- `processXMLDirect.ts`: import `FiscalRulesService`; passo 0 em `_convertAndSend()` com try/catch para não bloquear; `mappingRuleVersion` atualizado no `logManager.updateLog()` do passo 5
- `npx tsc --noEmit` em `functions/`: zero erros

## File List

**Novos arquivos:**
- `functions/src/services/fiscalRulesService.ts`
- `functions/src/callables/manageFiscalRules.ts`

**Arquivos modificados:**
- `functions/src/index.ts`
- `functions/src/callables/processXMLDirect.ts`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
