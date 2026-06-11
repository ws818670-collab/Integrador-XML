---
baseline_commit: 06085c905ed767915bf7aa03bcb9620e43227f70
---

# História 3.1: Backend — Upload, Validação e Criação do Log de Integração

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** review

## Story

Como operador,
Quero que o sistema valide meu XML antes de qualquer processamento e registre cada tentativa de integração,
Para que arquivos inválidos sejam rejeitados imediatamente e eu tenha rastreabilidade completa desde o início.

## Acceptance Criteria

1. Arquivos acima de 10MB são rejeitados via `XMLValidator.validateQuick()` com `HttpsError('invalid-argument', 'Arquivo excede o limite de 10MB.')` — sem criar log
2. XMLs com estrutura inválida são rejeitados via `XMLValidator.validate(xmlContent, modelo)` com mensagem clara — sem criar log
3. `IdempotencyManager.checkIdempotency(tenantId, hash)` é chamado — se mesmo XML já processado, resultado anterior é retornado sem reprocessar
4. Log criado com schema completo: `{ id, tenantId, model, environment, status: 'PENDING', xmlHash, xmlFileName, xmlStoragePath, mappingRuleVersion: null, uploadedBy, createdAt, updatedAt, expiresAt (now+90d), retryCount: 0 }`
5. Documento criado via `tenantDoc()` helper — nunca path manual
6. Toda transição de status futura deve usar `StateManager.transitionState()`

## Tasks / Subtasks

- [x] Task 1: Atualizar `IntegrationLog` em `functions/src/types.ts` com novos campos
  - [x] Adicionar `xmlHash?: string`
  - [x] Adicionar `xmlStoragePath?: string`
  - [x] Adicionar `mappingRuleVersion: string | null`
  - [x] Adicionar `expiresAt?: admin.firestore.Timestamp | Date`
  - [x] Adicionar `retryCount?: number`
  - [x] Adicionar `tenantId?: string`
  - [x] Expandir status para incluir uppercase PENDING/PROCESSING/SENT/FAILED e lowercase confirmed/rejected

- [x] Task 2: Corrigir `IntegrationLogManager` para usar `tenantCollection()` helper
  - [x] Substituir construção manual de path por `tenantCollection(tenantId, 'integration_logs')`
  - [x] Atualizar `createLog()` para aceitar e persistir novos campos obrigatórios

- [x] Task 3: Criar `functions/src/callables/uploadXML.ts`
  - [x] Auth check + `requireTenantAccess()`
  - [x] `XMLValidator.validateQuick()` — rejeita sem criar log
  - [x] `XMLValidator.validate(xmlContent, modelo)` — rejeita sem criar log
  - [x] `IdempotencyManager.checkIdempotency()` — retorna anterior se encontrado
  - [x] Upload XML para Cloud Storage via `StorageService`
  - [x] Calcula `xmlHash` via `IdempotencyManager.calculateHash()`
  - [x] Cria log com schema completo (status PENDING, expiresAt now+90d, retryCount 0, mappingRuleVersion null)
  - [x] Retorna `{ success, logId, filePath }`

- [x] Task 4: Atualizar `functions/src/index.ts`
  - [x] Remover função inline `uploadXML`
  - [x] Exportar nova `uploadXML` de `callables/uploadXML.ts`

- [x] Task 5: Build e verificação

## Dev Notes

### Decisões de Design

- O callable `uploadXML` é o ponto de entrada do novo fluxo (Épico 3). Ele faz validação completa + cria log PENDING antes de qualquer processamento.
- O processamento real (conversão XML→JSON + envio Avalara) é Story 3.2 (`processXMLDirect`).
- O frontend (Story 3.5) conectará os dois callables em sequência.
- Enquanto o frontend não é atualizado, o fluxo antigo (`processXMLManual`) continua funcionando em paralelo.
- `environment` é opcional na chamada — quando omitido, log fica sem ambiente definido até Story 3.5.
- `mappingRuleVersion: null` é intencional — será preenchido pela Story 5.2 (`FiscalRulesService`).
- `expiresAt = now + 90 dias` hardcoded nesta história — Story 6.1 tornará configurável por tenant.

### Regras de Idempotência

- `IdempotencyManager.calculateHash(xmlContent, tenantId, modelo)` gera SHA-256 de `xmlContent|tenantId|modelo`
- Se o hash já existe em `idempotency_keys` com `status: 'success'` → retorna resultado anterior (sem criar novo log)
- Se hash existe com `status: 'error'` → continua o fluxo normalmente (permite retry)
- Reprocessamentos manuais (Story 3.4) são permitidos — `IdempotencyManager` não bloqueia retries com `retryCount > 0`

### Schema do Log de Integração

```typescript
interface IntegrationLogDoc {
  // Campos novos (Story 3.1)
  tenantId: string;
  model: '55' | '57';          // alias: também salva como 'modelo' para compat
  xmlHash: string;
  xmlFileName: string;          // nome original do arquivo
  xmlStoragePath: string;       // path no Cloud Storage
  mappingRuleVersion: null;     // null até Story 5.2
  uploadedBy: string;           // uid do usuário
  expiresAt: Timestamp;         // now + 90 dias
  retryCount: 0;
  // Campos mantidos para compat
  fileName: string;             // = xmlFileName (backward compat)
  userId: string;               // = uploadedBy (backward compat)
  modelo: string;               // = model (backward compat)
  status: 'PENDING';
  environment?: 'sandbox' | 'production';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

## Dev Agent Record

### Implementation Plan

1. `types.ts` — expandir interface `IntegrationLog` com novos campos opcionais
2. `integrationLogManager.ts` — usar `tenantCollection()`, aceitar novos campos em `createLog()`
3. `callables/uploadXML.ts` — implementar callable completo
4. `index.ts` — substituir inline `uploadXML` pelo import de `callables/`

### Completion Notes

- Callable `uploadXML` criado em `functions/src/callables/uploadXML.ts`
- `IntegrationLogManager` corrigido para usar `tenantCollection()` — elimina path manual
- Novos campos adicionados ao tipo `IntegrationLog`: `xmlHash`, `xmlStoragePath`, `mappingRuleVersion`, `expiresAt`, `retryCount`, `tenantId`
- Status expandido para incluir valores uppercase usados pelo `StateManager`
- Resposta do callable mantém `filePath` para compat com frontend existente + adiciona `logId`
- Build executado com sucesso — zero erros de compilação

## File List

- `functions/src/types.ts` — atualizado
- `functions/src/services/integrationLogManager.ts` — atualizado
- `functions/src/callables/uploadXML.ts` — criado
- `functions/src/index.ts` — atualizado

## Change Log

- 2026-06-11: Story 3.1 implementada — uploadXML callable com validação completa + criação de log de integração com schema canônico
