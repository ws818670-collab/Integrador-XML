---
baseline_commit: 4155c9f5045b5b4a49fb3cb8093a630907b201b1
---

# História 3.4: Backend — Reprocessamento Manual de Integrações com Falha

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** review

## Story

Como operador,
Quero poder acionar o reprocessamento de documentos que falharam,
Para que eu resolva falhas pontuais sem precisar fazer um novo upload do mesmo arquivo.

## Acceptance Criteria

1. Callable `reprocessXML` recebe `{ tenantId, logId }` — `requireTenantAccess()` verificado
2. Se log está em PENDING, PROCESSING, SENT ou confirmed → `HttpsError('failed-precondition', 'Documento já está em processamento ou foi integrado com sucesso.')`
3. Se log está em FAILED ou rejected → reprocessamento prossegue
4. `retryCount` do log é incrementado em 1 antes do reprocessamento
5. Estado resetado via `StateManager`: FAILED→RETRYING→PROCESSING
6. `AuditLogger.logStateTransition()` registrado em cada transição
7. Pipeline de conversão e envio reutilizado (igual Story 3.2): XMLToJsonConverter + taxCodeOverride + AvalaraFiscalService.send()
8. Em sucesso: PROCESSING→SENT + `avalaraDocumentId` + `jsonStoragePath` no log + polling enfileirado
9. Em erro: PROCESSING→FAILED, errorMessage limpo, throw `HttpsError`
10. `IdempotencyManager` não bloqueia — reprocessamento sempre permitido via `retryCount > 0`

## Tasks / Subtasks

- [x] Task 1: Criar `functions/src/callables/reprocessXML.ts`
  - [x] Auth + `requireTenantAccess(tenantId, request.auth)`
  - [x] Lê log do Firestore; valida existência
  - [x] Verifica estado: PENDING/PROCESSING/SENT/confirmed → fail-precondition
  - [x] Incrementa `retryCount` no log
  - [x] StateManager: FAILED→RETRYING + AuditLogger
  - [x] StateManager: RETRYING→PROCESSING + AuditLogger
  - [x] Lê XML do Storage via `xmlStoragePath` (fallback: `fileName`)
  - [x] Conversão XML→JSON via XMLToJsonConverter + taxCodeOverride
  - [x] Salva JSON no Storage
  - [x] `AvalaraFiscalService.send()` → PROCESSING→SENT + avalaraDocumentId no log
  - [x] Enfileira polling via `TaskQueueManager.enqueuePollingTask()`
  - [x] Em erro: PROCESSING→FAILED + errorMessage limpo + HttpsError

- [x] Task 2: Adicionar export `reprocessXML` em `functions/src/index.ts`

- [x] Task 3: Build e verificação

## Dev Notes

### Decisões de Design

- `reprocessXML` segue o mesmo pipeline de conversão/envio do `processXMLDirect` (Story 3.2)
- A transição de estado para reprocessamento segue a máquina: FAILED→RETRYING→PROCESSING
  - RETRYING é o estado intermediário previsto pelo StateManager para retries
- O log `status` fica 'pending' (lowercase) durante RETRYING para compat com o frontend
- `IdempotencyManager` não é consultado — o `retryCount > 0` indica reprocessamento explícito
- `xmlStoragePath` do log é a fonte autoritativa do XML a reprocessar; fallback para `fileName` para compat legada
- `jsonStoragePath` salvo como `{tenantId}/nfe-{modelo}/json-enviados/{logId}_retry{retryCount}_{timestamp}.json`
- A função existente `reprocessIntegration` em index.ts é mantida para backward compat (não removida)

### Checagem de Estado

| status do log          | `integration_states.currentState` | Ação                     |
|------------------------|-----------------------------------|--------------------------|
| PENDING / pending      | PENDING                           | fail-precondition        |
| PROCESSING / processing| PROCESSING                        | fail-precondition        |
| SENT                   | SENT                              | fail-precondition        |
| confirmed / CONFIRMED  | CONFIRMED                         | fail-precondition        |
| FAILED / failed        | FAILED                            | reprocessa               |
| rejected               | FAILED                            | reprocessa               |

## Dev Agent Record

### Completion Notes

- `reprocessXML` criado em `functions/src/callables/reprocessXML.ts`
- Checagem de estado via `log.status` (cobre uppercase e lowercase)
- Transições FAILED→RETRYING→PROCESSING via StateManager antes do pipeline
- Pipeline idêntico ao Story 3.2: converter + taxCode + AvalaraFiscalService.send() + polling
- `jsonStoragePath` inclui sufixo `_retry{N}` para distinguir de envios originais
- Export adicionado em index.ts
- Build executado com sucesso

## File List

- `functions/src/callables/reprocessXML.ts` — criado
- `functions/src/index.ts` — adicionado export `reprocessXML`

## Change Log

- 2026-06-11: Story 3.4 implementada — reprocessXML callable com pipeline completo e máquina de estados
