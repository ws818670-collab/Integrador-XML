---
baseline_commit: "24a9ecb"
---

# História 6.2: Backend — Callables de Política de Retenção e Limpeza Manual

**Épico:** 6 — Retenção e Ciclo de Vida de Dados
**Status:** review

## Story

Como admin,
Quero poder configurar a política de retenção de dados por tenant e acionar uma limpeza manual quando necessário,
Para que eu tenha controle sobre o ciclo de vida dos dados sem precisar acessar o Firestore diretamente.

## Acceptance Criteria

1. Callable `setRetentionPolicy` valida admin + `requireTenantAccess`, salva `retentionDays` em `/tenants/{tenantId}/config/settings` via `tenantDoc()`, registra `logAdminAction`
2. Callable `triggerManualCleanup` valida admin + `requireTenantAccess`, deleta docs com `expiresAt < now()` das coleções `integration_logs` e `auditLogs` (subcoleção do tenant) em batches de 500; retorna `{ deletedCount: number }`; registra `logAdminAction` com `deletedCount`
3. Não-admin recebe `HttpsError('permission-denied', 'Apenas administradores podem executar esta operação.')`
4. Ambas exportadas de `functions/src/index.ts`
5. `npx tsc --noEmit` em `functions/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/callables/setRetentionPolicy.ts` (AC: 1, 3)
  - [x] Validar `request.auth?.token?.role !== 'admin'` → `HttpsError('permission-denied', ...)`
  - [x] `requireTenantAccess(tenantId, request.auth)`
  - [x] Ler `before` do doc `tenantDoc(tenantId, 'config', 'settings')`
  - [x] `tenantDoc(tenantId, 'config', 'settings').set({ retentionDays }, { merge: true })`
  - [x] `AuditLogger.logAdminAction({ action: 'set-retention-policy', tenantId, performedBy, before, after: { retentionDays } })`
  - [x] Retornar `{ success: true }`

- [x] Task 2: Criar `functions/src/callables/triggerManualCleanup.ts` (AC: 2, 3)
  - [x] Validar admin + `requireTenantAccess`
  - [x] Query `tenantCollection(tenantId, 'integration_logs').where('expiresAt', '<', now)` — processar em batches de 500
  - [x] Query `tenantCollection(tenantId, 'auditLogs').where('expiresAt', '<', now)` — idem
  - [x] Acumular `deletedCount`; retornar `{ deletedCount }`
  - [x] `AuditLogger.logAdminAction({ action: 'manual-cleanup', ..., after: { deletedCount } })`

- [x] Task 3: Exportar de `functions/src/index.ts` (AC: 4)
  - [x] `export { setRetentionPolicy } from './callables/setRetentionPolicy';`
  - [x] `export { triggerManualCleanup } from './callables/triggerManualCleanup';`

- [x] Task 4: Build check (AC: 5)
  - [x] `npx tsc --noEmit` em `functions/` — zero erros

- [x] Task 5: Atualizar sprint-status.yaml
  - [x] `6-2-...` → `review`

## Dev Notes

### Helper para deletar em batches de 500

```typescript
async function deleteInBatches(
  query: admin.firestore.Query,
  db: admin.firestore.Firestore
): Promise<number> {
  let deleted = 0;
  let hasMore = true;
  while (hasMore) {
    const snap = await query.limit(500).get();
    if (snap.empty) { hasMore = false; break; }
    const batch = db.batch();
    snap.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 500) hasMore = false;
  }
  return deleted;
}
```

### Coleções a limpar

- `tenantCollection(tenantId, 'integration_logs')` — logs de integração XML
- `tenantCollection(tenantId, 'auditLogs')` — logs de auditoria por tenant

### setRetentionPolicy — validação

Validar que `retentionDays` é número positivo inteiro (ex: `>= 1 && <= 3650`). Se inválido, retornar `HttpsError('invalid-argument', 'retentionDays deve ser um número entre 1 e 3650.')`.

### Padrão de admin check

```typescript
if (request.auth?.token?.role !== 'admin') {
  throw new functions.https.HttpsError('permission-denied', 'Apenas administradores podem executar esta operação.');
}
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `setRetentionPolicy.ts`: admin check + requireTenantAccess; valida retentionDays (1–3650, inteiro); lê `before` de `tenantDoc(tenantId, 'config', 'settings')`; set com merge; logAdminAction; retorna `{ success: true }`
- `triggerManualCleanup.ts`: admin check + requireTenantAccess; helper `deleteInBatches()` faz loop com `query.limit(500)` até `snap.empty`; limpa `integration_logs` e `auditLogs` com `expiresAt < now`; acumula `deletedCount`; logAdminAction; retorna `{ deletedCount }`
- `index.ts`: exports adicionados após manageTaxCodeOverrides
- `npx tsc --noEmit` em `functions/`: zero erros

## File List

**Novos arquivos:**
- `functions/src/callables/setRetentionPolicy.ts`
- `functions/src/callables/triggerManualCleanup.ts`

**Arquivos modificados:**
- `functions/src/index.ts`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
