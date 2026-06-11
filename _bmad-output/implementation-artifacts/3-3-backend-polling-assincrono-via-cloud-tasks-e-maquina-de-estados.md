---
baseline_commit: a73edd346a69ebdc92c24ff1a072d237c65a8565
---

# História 3.3: Backend — Polling Assíncrono via Cloud Tasks e Máquina de Estados

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** in-progress

## Story

Como operador,
Quero que o sistema consulte automaticamente o resultado da integração no Avalara sem bloquear minha interface,
Para que eu receba a confirmação final sem precisar aguardar ou recarregar a página.

## Acceptance Criteria

1. `TaskQueueManager.enqueuePollingTask()` é chamado após PROCESSING→SENT (já feito em Story 3.2) — nenhum polling síncrono na função principal
2. `processPollingTask` é um `onRequest` HTTP trigger acionado pelo Cloud Tasks com payload `{ tenantId, integrationId (logId), modelo, attempt }`
3. O handler lê o log do Firestore para obter `avalaraDocumentId` (campo `integrationId` do log) e `environment`
4. `AvalaraFiscalService.checkStatus(tenantId, environment, avalaraDocumentId)` é chamado para consultar status
5. Em "confirmed": `StateManager.transitionState(tenantId, logId, 'CONFIRMED', ...)` + log status='confirmed'
6. Em "rejected": `StateManager.transitionWithError(tenantId, logId, 'FAILED', errorMessage)` + log status='rejected' + `errorMessage` limpo
7. Em "pending"/"processing": enfileira retry via `TaskQueueManager.enqueueRetry()` se `attempt < maxAttempts`; senão SENT→FAILED
8. Em erro técnico: SENT→FAILED, log status='failed'
9. Sempre retorna HTTP 200 (Cloud Tasks não retenta em 200)
10. `AuditLogger.logStateTransition()` registrado em cada transição com `userId: 'system:polling-task'`

## Tasks / Subtasks

- [x] Task 1: Adicionar `AvalaraFiscalService.checkStatus()` método estático
  - [x] Aceita `(tenantId, environment, avalaraDocumentId)`
  - [x] Token via `getAvalaraToken()`, endpoint correto por ambiente
  - [x] Retorna `{ status: string; errorMessage?: string; rawResponse: unknown }`

- [x] Task 2: Criar `functions/src/callables/processPollingTask.ts`
  - [x] `onRequest` HTTP trigger (não `onCall` — Cloud Tasks usa HTTP direto)
  - [x] Parse `{ tenantId, integrationId (logId), modelo, attempt }` do body
  - [x] Lê log do Firestore para obter `avalaraDocumentId` e `environment`
  - [x] Verifica estado terminal (já confirmed/rejected) → 200 early return
  - [x] Chama `AvalaraFiscalService.checkStatus()`
  - [x] Mapeia resultado → transições corretas de estado
  - [x] `AuditLogger.logStateTransition()` em cada transição
  - [x] Enfileira retry via `TaskQueueManager.enqueueRetry()` se ainda pendente
  - [x] Sempre retorna HTTP 200

- [x] Task 3: Atualizar sprint-status.yaml com status corretos (3.1→review, 3.2→review, 3.3→in-progress)

- [x] Task 4: Build e verificação

## Dev Notes

### Decisões de Design

- `processPollingTask` é `onRequest` e não `onCall` — Cloud Tasks chama via HTTP POST direto sem o protocolo Firebase
- O corpo da task contém `integrationId` que equivale ao `logId` (não ao `avalaraDocumentId`)
- `avalaraDocumentId` é lido do Firestore: `logData.integrationId` (campo salvo em Story 3.2)
- `userId: 'system:polling-task'` usado nas chamadas de `AuditLogger` (processo automatizado)
- Retorno HTTP 200 sempre (sucesso ou falha tratada) para evitar retries automáticos do Cloud Tasks
- Se log já está em estado terminal (confirmed/rejected/CONFIRMED/FAILED) → 200 sem fazer nada (idempotência)
- Agenda de polling: 10s → 30s → 1min → 2min → 5min (5 tentativas máximas, configurado no TaskQueueManager)

### Mapeamento de Status Avalara → Estado

| Status Avalara             | StateManager           | Log status  |
|---------------------------|------------------------|-------------|
| confirmed / CONFIRMED      | SENT→CONFIRMED         | 'confirmed' |
| rejected / REJECTED        | SENT→FAILED            | 'rejected'  |
| pending / processing / 204 | retry ou SENT→FAILED   | inalterado  |
| erro técnico               | SENT→FAILED            | 'failed'    |

## Dev Agent Record

### Completion Notes

- `AvalaraFiscalService.checkStatus()` adicionado como método estático
- `processPollingTask.ts` criado como `onRequest` (HTTP trigger)
- Lê `avalaraDocumentId` de `logData.integrationId` e `environment` de `logData.environment`
- Transições corretas: confirmed→CONFIRMED, rejected→FAILED (com status='rejected'), pending→retry
- `AuditLogger` registrado em todas as transições com `userId: 'system:polling-task'`
- Build executado com sucesso

## File List

- `functions/src/services/avalaraFiscalService.ts` — adicionado método estático `checkStatus()`
- `functions/src/callables/processPollingTask.ts` — criado

## Change Log

- 2026-06-11: Story 3.3 implementada — processPollingTask onRequest + AvalaraFiscalService.checkStatus()
