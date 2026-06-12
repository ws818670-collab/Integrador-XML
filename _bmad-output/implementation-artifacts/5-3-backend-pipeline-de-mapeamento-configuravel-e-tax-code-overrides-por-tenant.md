---
baseline_commit: "d1c6474"
---

# História 5.3: Backend — Pipeline de Mapeamento Configurável e Tax Code Overrides por Tenant

**Épico:** 5 — Configuração Fiscal — Regras de Mapeamento e Tax Codes
**Status:** review

## Story

Como admin,
Quero controlar quais plugins de mapeamento estão ativos por modelo e definir substituições de códigos fiscais para cada cliente,
Para que o pipeline de conversão seja adaptável às particularidades de cada tenant.

## Acceptance Criteria

1. Callable `manageTaxCodeOverrides` existe em `functions/src/callables/manageTaxCodeOverrides.ts` e é exportada em `functions/src/index.ts`
2. Action "upsert": cria ou atualiza documento em `/tenants/{tenantId}/taxCodeOverrides/{originalCode}` via `tenantDoc()` helper; campos `updatedAt` e `updatedBy` sempre definidos; `AuditLogger.logAdminAction({ action: 'upsert-tax-code-override', tenantId, performedBy, before?, after, timestamp })` registrado
3. Action "bulk-import": recebe array de overrides; usa batches de no máximo 500 operações (limite Firestore); retorna `{ total, created, updated, errors: string[] }`
4. Action "delete": deleta documento do Firestore; `logAdminAction({ action: 'delete-tax-code-override', ... })` registrado
5. `applyOverrides(tenantId, jsonPayload)` adicionado a `tenantTaxCodeService.ts`: lê todos os docs em `taxCodeOverrides` do tenant; substitui valores matching `originalCode` por `customCode` em busca profunda (deep) no JSON payload; retorna payload modificado
6. Arquivo `functions/src/services/mappingPipelineManager.ts` criado com design comment documentando a decisão: plugins registrados via code-side (`mappingPluginRegistry.ts`) com configuração de ativação/ordem por modelo armazenada em Firestore (caminho: `/tenants/{tenantId}/pipelineConfig/{model}`)
7. `npx tsc --noEmit` em `functions/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/callables/manageTaxCodeOverrides.ts` (AC: 1, 2, 3, 4)
  - [x] Importar `TaxCodeOverride` de `'../types/taxCodeOverride'`
  - [x] Importar `AuditLogger`, `requireTenantAccess`, `tenantDoc`, `tenantCollection`
  - [x] Action "upsert": ler doc existente para `before`, escrever via `tenantDoc(tenantId, 'taxCodeOverrides', originalCode).set()` com `updatedAt: Timestamp.now()`, `updatedBy: uid`; `logAdminAction` com before/after
  - [x] Action "bulk-import": ler snapshot existente para determinar created/updated; batch writes ≤ 500 por batch; retornar `{ total, created, updated, errors }`
  - [x] Action "delete": `tenantDoc(tenantId, 'taxCodeOverrides', originalCode).delete()`; `logAdminAction`
  - [x] Validação de role admin (`request.auth?.token?.role !== 'admin'` → `permission-denied`)
  - [x] `requireTenantAccess(tenantId, request.auth)` antes de qualquer operação

- [x] Task 2: Adicionar `applyOverrides()` a `tenantTaxCodeService.ts` (AC: 5)
  - [x] Importar `TaxCodeOverride` de `'../types/taxCodeOverride'`
  - [x] Importar `tenantCollection` de `'./tenantAccess'`
  - [x] Adicionar função helper privada `_deepReplaceValues(obj, overrideMap)` para substituição deep em JSON
  - [x] Adicionar função exportada `applyOverrides(tenantId, jsonPayload): Promise<Record<string, unknown>>`
  - [x] NÃO modificar nenhuma das funções existentes (`getTenantTaxCodeSelection`, `getTenantTaxCodeOverride`, etc.)

- [x] Task 3: Criar `functions/src/services/mappingPipelineManager.ts` (AC: 6)
  - [x] Arquivo apenas com design comment documentando a decisão de registro code-side
  - [x] Exportar placeholder/stub para eventuais configurações de pipeline (sem implementação real nesta story)

- [x] Task 4: Registrar `manageTaxCodeOverrides` em `functions/src/index.ts` (AC: 1)
  - [x] Adicionar export de `manageTaxCodeOverrides`

- [x] Task 5: Build check (AC: 7)
  - [x] `npx tsc --noEmit` em `functions/` — zero erros

- [x] Task 6: Atualizar sprint-status.yaml
  - [x] `5-3-...` → `review`
  - [x] Atualizar `last_updated`

## Dev Notes

### `manageTaxCodeOverrides` — detalhes de implementação

**Action "upsert":**
```typescript
case 'upsert': {
  const { originalCode, customCode, description } = request.data;
  const ref = tenantDoc(tenantId, 'taxCodeOverrides', originalCode);
  const existing = await ref.get();
  const before = existing.exists ? existing.data() : undefined;

  const data: TaxCodeOverride = {
    originalCode,
    customCode,
    description,
    updatedAt: admin.firestore.Timestamp.now(),
    updatedBy: uid,
  };
  await ref.set(data);
  await AuditLogger.logAdminAction({ action: 'upsert-tax-code-override', tenantId, performedBy: uid, before, after: data });
  return { success: true };
}
```

**Action "bulk-import" — batches de 500:**
```typescript
case 'bulk-import': {
  const { overrides } = request.data as { overrides: Array<{ originalCode: string; customCode: string; description?: string }> };
  
  // Ler existentes para determinar created vs updated
  const existingSnap = await tenantCollection(tenantId, 'taxCodeOverrides').get();
  const existingCodes = new Set(existingSnap.docs.map(doc => doc.id));

  let created = 0, updated = 0;
  const errors: string[] = [];
  const db = admin.firestore();
  const BATCH_SIZE = 500;

  for (let i = 0; i < overrides.length; i += BATCH_SIZE) {
    const chunk = overrides.slice(i, i + BATCH_SIZE);
    const batch = db.batch();
    for (const item of chunk) {
      try {
        const ref = tenantDoc(tenantId, 'taxCodeOverrides', item.originalCode);
        const data: TaxCodeOverride = {
          originalCode: item.originalCode,
          customCode: item.customCode,
          description: item.description,
          updatedAt: admin.firestore.Timestamp.now(),
          updatedBy: uid,
        };
        batch.set(ref, data);
        if (existingCodes.has(item.originalCode)) updated++;
        else created++;
      } catch (e: any) {
        errors.push(`${item.originalCode}: ${e.message}`);
      }
    }
    await batch.commit();
  }
  return { success: true, total: overrides.length, created, updated, errors };
}
```

### `applyOverrides()` — substituição deep

A função `applyOverrides` faz uma busca profunda em um objeto JSON e substitui valores string que correspondam a `originalCode` por `customCode`:

```typescript
function _deepReplaceValues(
  obj: Record<string, unknown>,
  overrideMap: Map<string, string>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string' && overrideMap.has(value)) {
      result[key] = overrideMap.get(value);
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = _deepReplaceValues(value as Record<string, unknown>, overrideMap);
    } else if (Array.isArray(value)) {
      result[key] = value.map(item =>
        item !== null && typeof item === 'object'
          ? _deepReplaceValues(item as Record<string, unknown>, overrideMap)
          : (typeof item === 'string' && overrideMap.has(item) ? overrideMap.get(item) : item)
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function applyOverrides(
  tenantId: string,
  jsonPayload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const snap = await tenantCollection(tenantId, 'taxCodeOverrides').get();
  if (snap.empty) return jsonPayload;

  const overrideMap = new Map<string, string>();
  snap.docs.forEach(doc => {
    const data = doc.data() as TaxCodeOverride;
    overrideMap.set(data.originalCode, data.customCode);
  });

  return _deepReplaceValues(jsonPayload, overrideMap);
}
```

### `mappingPipelineManager.ts` — design comment

Este arquivo apenas documenta a decisão arquitetural. Nenhuma lógica de runtime é implementada nesta story — isso ficará para uma story futura ou próximo épico.

Design: plugins registrados code-side via `mappingPluginRegistry.ts` (pattern já existe). Configuração de ativação/ordem por modelo pode ser armazenada em `/tenants/{tenantId}/pipelineConfig/{model}` no Firestore, mas a leitura disso fica fora do escopo desta story.

### Estado de `tenantTaxCodeService.ts`

Este arquivo tem ~271 linhas com lógica complexa de resolução de CNPJs e override de tax codes legados (lendo do documento do tenant direto). **NÃO modificar** as funções existentes. Apenas ADICIONAR as novas funções no final do arquivo.

Imports a adicionar (no topo do arquivo, após os existentes):
```typescript
import type { TaxCodeOverride } from '../types/taxCodeOverride';
import { tenantCollection } from './tenantAccess';
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `manageTaxCodeOverrides.ts`: callable com 3 actions (upsert/bulk-import/delete); upsert usa `ref.set()` para criar ou sobrescrever; bulk-import lê snapshot existente para calcular created/updated, depois batches de 500; delete com verificação de existência; `logAdminAction` em todas as writes
- `tenantTaxCodeService.ts`: imports `TaxCodeOverride` e `tenantCollection` adicionados; `_deepReplaceValues()` helper privado e `applyOverrides()` adicionados no final do arquivo; nenhuma função existente modificada
- `mappingPipelineManager.ts`: apenas design comment documentando decisão: code-side registration via `mappingPluginRegistry.ts`, config de ativação/ordem em `/tenants/{tenantId}/pipelineConfig/{model}`
- `index.ts`: export `manageTaxCodeOverrides` adicionado
- `npx tsc --noEmit` em `functions/`: zero erros

## File List

**Novos arquivos:**
- `functions/src/callables/manageTaxCodeOverrides.ts`
- `functions/src/services/mappingPipelineManager.ts`

**Arquivos modificados:**
- `functions/src/services/tenantTaxCodeService.ts`
- `functions/src/index.ts`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
