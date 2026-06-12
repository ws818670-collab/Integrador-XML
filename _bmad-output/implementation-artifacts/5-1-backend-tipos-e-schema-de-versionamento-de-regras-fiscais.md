---
baseline_commit: "5d490ad"
---

# História 5.1: Backend — Tipos e Schema de Versionamento de Regras Fiscais

**Épico:** 5 — Configuração Fiscal — Regras de Mapeamento e Tax Codes
**Status:** review

## Story

Como admin,
Quero que o sistema mantenha as versões de regras fiscais de forma estruturada no banco de dados,
Para que eu possa ativar, deprecar e fazer rollback de versões com segurança e rastreabilidade completa.

## Acceptance Criteria

1. `functions/src/types/fiscalRules.ts` existe e exporta a interface `FiscalRuleVersion` com os campos: `id: string`, `tenantId: string`, `model: '55' | '57'`, `version: string`, `active: boolean`, `deprecated: boolean`, `appliedCount: number`, `createdAt: admin.firestore.Timestamp`, `deprecatedAt?: admin.firestore.Timestamp`, `rollbackReason?: string`
2. `hosting/src/types/fiscalRules.ts` existe e exporta a interface `FiscalRuleVersion` compatível com Firestore — todos os campos idênticos ao backend, exceto `createdAt` e `deprecatedAt` que usam `Date` (frontend)
3. O schema Firestore para `FiscalRuleVersion` é `/tenants/{tenantId}/rules/{model}/versions/{versionId}` — documentado como JSDoc; path construído via `tenantCollection(tenantId, 'rules').doc(model).collection('versions')` (implementação real em Story 5.2)
4. Apenas um documento `active: true` por combinação `{tenantId}/{model}` — invariante documentada como comentário JSDoc no tipo; garantida por `FiscalRulesService` (Story 5.2)
5. `functions/src/types/taxCodeOverride.ts` existe e exporta a interface `TaxCodeOverride` com: `originalCode: string`, `customCode: string`, `description?: string`, `updatedAt: admin.firestore.Timestamp`, `updatedBy: string` — path Firestore: `/tenants/{tenantId}/taxCodeOverrides/{originalCode}` (originalCode = document ID)
6. `npx tsc --noEmit` em `hosting/` e `functions/` retorna zero erros
7. O arquivo legado `functions/src/services/fiscalRuleVersionManager.ts` NÃO é modificado — ele exporta uma interface `FiscalRuleVersion` diferente (campo `modelo` em vez de `model`, sem `tenantId`, sem `deprecatedAt`) e deve coexistir sem conflito de importação

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/types/fiscalRules.ts` (AC: 1, 3, 4)
  - [x] Criar pasta `functions/src/types/` se não existir
  - [x] Importar `* as admin from 'firebase-admin'` no topo
  - [x] Definir e exportar interface `FiscalRuleVersion` com campos exatos do AC 1
  - [x] Adicionar JSDoc com path Firestore e invariante de `active: true` único por `{tenantId}/{model}`

- [x] Task 2: Criar `hosting/src/types/fiscalRules.ts` (AC: 2)
  - [x] Definir e exportar interface `FiscalRuleVersion` com todos os campos do AC 2 (`Date` em vez de `Timestamp`)
  - [x] Sem imports externos — apenas tipos primitivos e `Date` nativa

- [x] Task 3: Criar `functions/src/types/taxCodeOverride.ts` (AC: 5)
  - [x] Importar `* as admin from 'firebase-admin'` no topo
  - [x] Definir e exportar interface `TaxCodeOverride` com campos exatos do AC 5
  - [x] Adicionar JSDoc com path Firestore e nota de que `originalCode` é o document ID

- [x] Task 4: Build check + validação (AC: 6, 7)
  - [x] `npx tsc --noEmit` em `functions/` — zero erros
  - [x] `npx tsc --noEmit` em `hosting/` — zero erros
  - [x] Confirmar que `fiscalRuleVersionManager.ts` não foi tocado (comparar com estado anterior)

- [x] Task 5: Atualizar sprint-status.yaml (workflow)
  - [x] `epic-5` → `in-progress`
  - [x] `5-1-backend-tipos-e-schema-de-versionamento-de-regras-fiscais` → `done`
  - [x] Atualizar `last_updated`

## Dev Notes

### Contexto crítico — arquivo legado em conflito

**`functions/src/services/fiscalRuleVersionManager.ts`** já existe e exporta uma interface `FiscalRuleVersion` com schema incompatível:

```typescript
// LEGADO — schema errado, NÃO modificar nesta story
export interface FiscalRuleVersion {
  id: string;
  version: string;
  modelo: '55' | '57';   // ← campo errado (deve ser 'model')
  description: string;   // ← não está no novo schema
  rules: Record<string, unknown>; // ← não está no novo schema
  active: boolean;
  deprecated: boolean;
  createdAt: Date;       // ← deve ser admin.firestore.Timestamp
  createdBy: string;     // ← não está no novo schema
  appliedCount: number;
  lastAppliedAt?: Date;  // ← não está no novo schema
  notes?: string;        // ← não está no novo schema
  // FALTAM: tenantId, deprecatedAt, rollbackReason
}
```

- **Coleção errada**: usa `fiscal_rule_versions` em vez de `rules/{model}/versions`
- **Sem `tenantAccess`**: constrói paths manualmente sem `tenantCollection()`
- **Não modificar** `fiscalRuleVersionManager.ts` nesta story — ele será substituído por `FiscalRulesService` na Story 5.2
- **Sem conflito de import**: os dois arquivos terão interfaces `FiscalRuleVersion` com o mesmo nome mas em módulos diferentes. TypeScript não se importa — só conflita se importados no mesmo arquivo. Story 5.2 resolverá isso substituindo o legado.

### Implementação — `functions/src/types/fiscalRules.ts`

```typescript
import * as admin from 'firebase-admin';

/**
 * Versão de regra fiscal por modelo de documento.
 *
 * Path Firestore: /tenants/{tenantId}/rules/{model}/versions/{versionId}
 * Construção: tenantCollection(tenantId, 'rules').doc(model).collection('versions')
 *
 * Invariante: apenas um documento com active: true pode existir por {tenantId}/{model}.
 * Essa invariante é garantida por FiscalRulesService (Story 5.2), nunca por escrita direta.
 */
export interface FiscalRuleVersion {
  id: string;
  tenantId: string;
  model: '55' | '57';
  version: string;
  active: boolean;
  deprecated: boolean;
  appliedCount: number;
  createdAt: admin.firestore.Timestamp;
  deprecatedAt?: admin.firestore.Timestamp;
  rollbackReason?: string;
}
```

### Implementação — `hosting/src/types/fiscalRules.ts`

```typescript
/**
 * Versão de regra fiscal — interface frontend.
 *
 * Idêntica ao backend exceto que Timestamp é representado como Date
 * após normalização via normalizeDateField() do xmlService.
 *
 * Path Firestore: /tenants/{tenantId}/rules/{model}/versions/{versionId}
 */
export interface FiscalRuleVersion {
  id: string;
  tenantId: string;
  model: '55' | '57';
  version: string;
  active: boolean;
  deprecated: boolean;
  appliedCount: number;
  createdAt: Date;
  deprecatedAt?: Date;
  rollbackReason?: string;
}
```

### Implementação — `functions/src/types/taxCodeOverride.ts`

```typescript
import * as admin from 'firebase-admin';

/**
 * Override de código fiscal por tenant.
 *
 * Path Firestore: /tenants/{tenantId}/taxCodeOverrides/{originalCode}
 * O document ID É o originalCode — evita duplicatas por design.
 * Acesso: tenantDoc(tenantId, 'taxCodeOverrides', originalCode)
 */
export interface TaxCodeOverride {
  originalCode: string;
  customCode: string;
  description?: string;
  updatedAt: admin.firestore.Timestamp;
  updatedBy: string;
}
```

### Firestore path — detalhes de construção

Para `FiscalRuleVersion`:
```typescript
// via tenantAccess helpers (Story 5.2 vai usar isso):
import { tenantCollection } from '../services/tenantAccess';

const versionsRef = tenantCollection(tenantId, 'rules')
  .doc(model)
  .collection('versions');
// resultado: tenants/{tenantId}/rules/{model}/versions
```

Para `TaxCodeOverride`:
```typescript
import { tenantDoc } from '../services/tenantAccess';

const overrideRef = tenantDoc(tenantId, 'taxCodeOverrides', originalCode);
// resultado: tenants/{tenantId}/taxCodeOverrides/{originalCode}
```

### Pasta `functions/src/types/`

Não existe ainda — é uma nova pasta. Criar os 3 arquivos dentro dela diretamente sem index de barril (não necessário nesta story).

### Pasta `hosting/src/types/`

Já existe com `common.ts`, `preferences.ts`, `auth.ts`. Criar `fiscalRules.ts` seguindo o mesmo padrão sem barrel export — importar diretamente.

## Dev Agent Record

### Debug Log
_(sem bloqueios — implementação direta)_

### Completion Notes
- Criada pasta `functions/src/types/` (nova)
- `functions/src/types/fiscalRules.ts`: interface `FiscalRuleVersion` com todos os 10 campos do AC 1, incluindo `model: '55' | '57'` (não `modelo`), `createdAt/deprecatedAt` como `admin.firestore.Timestamp`, e JSDoc documentando path e invariante
- `hosting/src/types/fiscalRules.ts`: mesma interface com `Date` para campos de timestamp — sem imports externos
- `functions/src/types/taxCodeOverride.ts`: interface `TaxCodeOverride` com `originalCode` como campo e document ID, `updatedAt` como `admin.firestore.Timestamp`
- `fiscalRuleVersionManager.ts` não modificado — coexistência sem conflito de import confirmada (módulos separados)
- `npx tsc --noEmit`: zero erros em `functions/` e `hosting/`

## File List

**Novos arquivos:**
- `functions/src/types/fiscalRules.ts`
- `hosting/src/types/fiscalRules.ts`
- `functions/src/types/taxCodeOverride.ts`

**Arquivos modificados:**
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
