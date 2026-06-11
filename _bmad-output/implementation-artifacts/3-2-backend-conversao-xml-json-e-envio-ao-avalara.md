---
baseline_commit: f6f5bc2bf6db2b37a7c69e6a74fec4b2aed7fbe7
---

# História 3.2: Backend — Conversão XML→JSON e Envio ao Avalara

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** review

## Story

Como operador,
Quero que o sistema converta automaticamente meu XML para o formato aceito pelo Avalara e o envie,
Para que a integração aconteça sem nenhuma intervenção técnica minha.

## Acceptance Criteria

1. `processXMLDirect` aceita `{ tenantId, logId }` — lê o log PENDING do Firestore e faz download do XML do Storage
2. `StateManager.transitionState(tenantId, logId, 'PROCESSING', ...)` é chamado ao iniciar o processamento (PENDING → PROCESSING)
3. `AuditLogger.logStateTransition()` é registrado em cada transição
4. Conversão via `XMLToJsonConverter`: NFe55 usa `convertNFe55()`, CTe57 usa `convertCTe57()`
5. `tenantTaxCodeService` aplica overrides de tax code
6. Envio ao Avalara via `AvalaraFiscalService.send(tenantId, environment, jsonPayload)` com endpoint correto por ambiente
7. Token obtido via `getAvalaraToken()` — nunca autenticação direta
8. Em sucesso: PROCESSING → SENT, `avalaraDocumentId` e `jsonStoragePath` registrados no log
9. Em falha: PROCESSING → FAILED, `errorMessage` limpo (sem stack trace), erro como `HttpsError`

## Tasks / Subtasks

- [x] Task 1: Adicionar `AvalaraFiscalService.send()` método estático
  - [x] Aceita `(tenantId, environment, jsonPayload)`
  - [x] Token via `getAvalaraToken()`, endpoint correto por ambiente

- [x] Task 2: Refatorar `processXMLDirect.ts`
  - [x] Aceitar `logId` como input alternativo ao `xmlContent` direto
  - [x] Quando `logId` fornecido: ler log PENDING, download XML do Storage
  - [x] Transição PENDING → PROCESSING via StateManager + AuditLogger
  - [x] Conversão via XMLToJsonConverter + tax code overrides
  - [x] Salvar JSON em Storage, registrar `jsonStoragePath` no log
  - [x] Envio via `AvalaraFiscalService.send()`
  - [x] Transição PROCESSING → SENT, registrar `avalaraDocumentId` no log
  - [x] Em erro: transição PROCESSING → FAILED, errorMessage limpo, throw HttpsError

- [x] Task 3: Build e verificação

## Dev Notes

### Decisões de Design

- O callable `processXMLDirect` suporta dois modos:
  - **Novo (Story 3.2):** recebe `{ tenantId, logId }` — lê o log PENDING criado por `uploadXML`
  - **Legado (backward compat):** recebe `{ tenantId, xmlContent, modelo, environment }` — cria seu próprio log
- `AvalaraFiscalService.send()` é um método estático que encapsula token + endpoint por ambiente
- `jsonStoragePath` é salvo como `{tenantId}/nfe-{modelo}/json-enviados/{logId}_{timestamp}.json`
- Erros de Avalara (HTTP 400/422) mostram código do erro mas sem stack trace raw
- Se o log PENDING não existe ou status ≠ PENDING, retorna `failed-precondition`

### Fluxo do Novo Modo

```
Frontend → uploadXML (Story 3.1) → { logId }
         → processXMLDirect({ tenantId, logId }) (Story 3.2)
              ├── lê log PENDING
              ├── PENDING → PROCESSING
              ├── download XML do Storage
              ├── conversão XML → JSON
              ├── aplica tax code overrides
              ├── salva JSON no Storage
              ├── envia ao Avalara
              ├── PROCESSING → SENT
              └── enfileira polling (Story 3.3)
```

## Dev Agent Record

### Completion Notes

- `AvalaraFiscalService.send()` adicionado como método estático
- `processXMLDirect.ts` refatorado para aceitar `logId`
- Quando `logId` fornecido: lê log, valida status PENDING, faz download XML
- Transições de estado corretas: PENDING→PROCESSING→SENT (ou FAILED)
- `jsonStoragePath` e `avalaraDocumentId` registrados no log em caso de sucesso
- Erro limpo: mensagem do Avalara sem stack trace, sempre como `HttpsError`
- Build executado com sucesso

## File List

- `functions/src/services/avalaraFiscalService.ts` — adicionado método estático `send()`
- `functions/src/callables/processXMLDirect.ts` — refatorado para aceitar `logId`

## Change Log

- 2026-06-11: Story 3.2 implementada — processXMLDirect refatorado com suporte a logId e transições corretas
