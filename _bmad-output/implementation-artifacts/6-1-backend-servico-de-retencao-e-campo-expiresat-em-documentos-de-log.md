---
baseline_commit: "95656bf"
---

# História 6.1: Backend — Serviço de Retenção e Campo expiresAt em Documentos de Log

**Épico:** 6 — Retenção e Ciclo de Vida de Dados
**Status:** review

## Story

Como desenvolvedor implementando a camada de dados,
Quero criar o `RetentionService` e tornar o cálculo de `expiresAt` configurável por tenant,
Para que a política de retenção seja ajustável sem deploy e o Firestore TTL cuide da expiração automaticamente.

## Acceptance Criteria

1. `RetentionService.calculateExpiresAt(tenantId)` lê `retentionDays` de `/tenants/{tenantId}/config/settings` via `tenantDoc()` helper; se não configurado, usa 90 dias como padrão
2. `uploadXML.ts` passa a usar `RetentionService.calculateExpiresAt(tenantId)` em vez do `EXPIRES_AT_DAYS` hardcoded — constante removida
3. Logs de auditoria criados por `AuditLogger.log()` e `AuditLogger.logAdminAction()` também incluem campo `expiresAt`
4. `npx tsc --noEmit` em `functions/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/services/retentionService.ts` (AC: 1)
  - [x] Classe privada `_RetentionService` com singleton exportado `RetentionService`
  - [x] Método `calculateExpiresAt(tenantId?: string)`: lê `retentionDays` de `tenantDoc(tenantId, 'config', 'settings')`; default 90 dias
  - [x] Constante `DEFAULT_RETENTION_DAYS = 90` exportada

- [x] Task 2: Atualizar `functions/src/callables/uploadXML.ts` (AC: 2)
  - [x] Importar `RetentionService` de `'../services/retentionService'`
  - [x] Remover `const EXPIRES_AT_DAYS = 90;`
  - [x] Substituir cálculo de `expiresAt` por `await RetentionService.calculateExpiresAt(tenantId)`

- [x] Task 3: Atualizar `functions/src/services/auditLogger.ts` (AC: 3)
  - [x] Importar `RetentionService`
  - [x] Em `log()`: calcular `expiresAt` via `RetentionService.calculateExpiresAt(tenantId)` (com fallback default se tenantId ausente) e incluir no documento
  - [x] Em `logAdminAction()`: calcular `expiresAt` via `RetentionService.calculateExpiresAt(params.tenantId)` e incluir no documento

- [x] Task 4: Build check (AC: 4)
  - [x] `npx tsc --noEmit` em `functions/` — zero erros

- [x] Task 5: Atualizar sprint-status.yaml
  - [x] `epic-6` → `in-progress`
  - [x] `6-1-...` → `review`

## Dev Notes

### Path do documento de configuração

`tenantDoc(tenantId, 'config', 'settings')` → `/tenants/{tenantId}/config/settings`

O campo `retentionDays` fica neste documento. A callable `setRetentionPolicy` (Story 6.2) gravará neste mesmo path.

### RetentionService — assinatura

```typescript
export const DEFAULT_RETENTION_DAYS = 90;

class _RetentionService {
  async calculateExpiresAt(tenantId?: string): Promise<admin.firestore.Timestamp> {
    let days = DEFAULT_RETENTION_DAYS;
    if (tenantId) {
      try {
        const snap = await tenantDoc(tenantId, 'config', 'settings').get();
        if (snap.exists) {
          const d = (snap.data() ?? {}).retentionDays;
          if (typeof d === 'number' && d > 0) days = d;
        }
      } catch (_) { /* usa default */ }
    }
    return admin.firestore.Timestamp.fromDate(
      new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    );
  }
}
export const RetentionService = new _RetentionService();
```

### uploadXML.ts — mudança

```typescript
// Remover:
const EXPIRES_AT_DAYS = 90;
// e:
const expiresAt = admin.firestore.Timestamp.fromDate(
  new Date(now.toDate().getTime() + EXPIRES_AT_DAYS * 24 * 60 * 60 * 1000)
);

// Adicionar antes de logData:
const expiresAt = await RetentionService.calculateExpiresAt(tenantId);
```

### auditLogger.ts — expiresAt

Adicionar `expiresAt` no método `log()` e `logAdminAction()`. Como `log()` pode ser chamado sem tenantId (ex: `logUserCreated`), `RetentionService.calculateExpiresAt()` sem argumento usa o default.

```typescript
// Dentro do try em log():
const expiresAt = await RetentionService.calculateExpiresAt(tenantId);
const auditEntry: AuditLog = { ...campos..., expiresAt };
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `retentionService.ts`: singleton `RetentionService`, `calculateExpiresAt(tenantId?)` lê `retentionDays` de `tenantDoc(tenantId, 'config', 'settings')` com default 90 dias; erro de leitura silenciado — usa default
- `uploadXML.ts`: removida constante `EXPIRES_AT_DAYS = 90`; `expiresAt` calculado por `await RetentionService.calculateExpiresAt(tenantId)`
- `auditLogger.ts`: `AuditLog` e `AdminActionLog` ganharam campo `expiresAt?`; ambos `log()` e `logAdminAction()` calculam e incluem `expiresAt`; `log()` passa `tenantId` opcional (sem tenantId usa o default 90 dias)
- `npx tsc --noEmit` em `functions/`: zero erros

## File List

**Novos arquivos:**
- `functions/src/services/retentionService.ts`

**Arquivos modificados:**
- `functions/src/callables/uploadXML.ts`
- `functions/src/services/auditLogger.ts`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
