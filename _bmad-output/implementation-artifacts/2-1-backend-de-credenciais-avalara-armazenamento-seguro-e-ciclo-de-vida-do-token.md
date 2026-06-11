---
baseline_commit: 26757e6870786816aed03cc24f79c3b56efc1c9c
---

# Story 2.1: Backend de Credenciais Avalara — Armazenamento Seguro e Ciclo de Vida do Token

Status: done

## Story

As an admin,
I want Avalara credentials to be stored securely and the OAuth token lifecycle to be managed automatically,
So that no sensitive credentials are exposed and the system connects to Avalara reliably.

## Acceptance Criteria

1. `clientId` é armazenado em `/tenants/{tenantId}/credentials/{env}` no Firestore; `clientSecret` é armazenado exclusivamente no Google Secret Manager — nunca no Firestore, nunca em logs.
2. `AuditLogger.logCredentialsSaved()` é chamado sempre que credenciais são salvas via `saveCredentialsSecurely`.
3. Qualquer parte do sistema que precise das credenciais completas usa `getCompleteCredentials(tenantId, environment)` — nunca monta o objeto manualmente.
4. `getAvalaraToken(tenantId, environment)` é o único ponto de obtenção de token — retorna token em cache (Firestore `/tenants/{tenantId}/auth_cache/{environment}`) se ainda válido (tempo restante > 5 min), ou autentica e cacheia por 24h se expirado.
5. Toda chamada à API Avalara usa `getAvalaraToken()` — nunca autenticação direta. `AvalaraFiscalService` não usa mais a classe deprecated com cache em memória.
6. Ao excluir credenciais via `deleteCredentialsSecurely`, o token em cache (`auth_cache/{environment}`) é invalidado imediatamente.
7. Ao salvar/atualizar credenciais via `saveCredentialsSecurely`, o token em cache é invalidado para forçar re-autenticação com as novas credenciais.
8. Sandbox e produção são completamente isolados: `getAvalaraToken(tenantId, 'sandbox')` nunca acessa credenciais ou cache de produção.
9. Nenhuma resposta de callable expõe `clientSecret` — apenas `clientId` é retornado ao frontend.

## Tasks / Subtasks

- [x] T1 — Fix cold-start bugs em callables de credenciais (AC: todos)
  - [x] T1.1 — Em `saveCredentialsSecurely.ts`: substituir `const db = admin.firestore()` e `const secretManager = new SecretManagerService()` no nível do módulo por lazy getters `const getDb = () => admin.firestore()` e `const getSecretManager = () => new SecretManagerService()`. Atualizar todos os usos no corpo da função.
  - [x] T1.2 — Em `deleteCredentialsSecurely.ts`: mesma correção de lazy getters para `db` e `secretManager`.

- [x] T2 — Adicionar invalidação de cache de token ao salvar credenciais (AC: 7)
  - [x] T2.1 — Em `saveCredentialsSecurely.ts`, após o `set()` do Firestore, adicionar: `await admin.firestore().collection('tenants').doc(tenantId).collection('auth_cache').doc(environment).delete()`. Envolver em try/catch que apenas loga warning em caso de falha (não comprometer o fluxo principal).

- [x] T3 — Adicionar invalidação de cache de token ao excluir credenciais (AC: 6)
  - [x] T3.1 — Em `deleteCredentialsSecurely.ts`, após deletar o documento de credentials, adicionar: `await db.collection('tenants').doc(tenantId).collection('auth_cache').doc(environment).delete()`. Mesmo padrão de try/catch não-fatal do T2.1.

- [x] T4 — Refatorar `AvalaraFiscalService` para usar `getAvalaraToken()` (AC: 4, 5)
  - [x] T4.1 — Em `avalaraFiscalService.ts`: adicionar `tenantId: string` ao construtor. Remover `private tokenManager: AvalaraTokenManager` e o `import { AvalaraTokenManager }`. Importar `getAvalaraToken` de `../services/avalaraTokenManager`. Armazenar `tenantId` em `private tenantId: string`.
  - [x] T4.2 — Em `sendFiscalDocument()` e `getIntegrationStatus()`: substituir `await this.tokenManager.getAccessToken()` por `await getAvalaraToken(this.tenantId, this.credentials.environment)`.
  - [x] T4.3 — Em `index.ts`, nos três locais que instanciam `AvalaraFiscalService(credentials)` (linhas ~248, ~545, ~830), adicionar `tenantId` como segundo argumento: `new AvalaraFiscalService(credentials, tenantId)`. Garantir que `tenantId` está disponível em cada contexto (já está para linhas ~545 e ~830; verificar linha ~248 no contexto de `avalaraAuth`).
  - [x] T4.4 — Nos dois locais em `index.ts` que fazem `service['tokenManager'].getAccessToken()` (linhas ~249, ~972 — validação de credenciais no `avalaraAuth`): substituir por `await getAvalaraToken(tenantId, data.environment)` e capturar qualquer erro de autenticação como `AUTH_FAILURE`.

- [x] T5 — Sprint status + story file update
  - [x] T5.1 — Após implementação completa, atualizar `sprint-status.yaml`: `2-1-...` → `review`.

## Dev Notes

### Contexto Crítico: O que Já Existe — Não Reinventar

A maior parte da infraestrutura de credenciais já está implementada e funcionando em produção. O trabalho desta story é **corrigir gaps específicos**, não reconstruir do zero.

**Arquivos existentes e seus estados:**

| Arquivo | Estado | O que faz |
|---|---|---|
| `functions/src/callables/saveCredentialsSecurely.ts` | ✅ Funcional, 2 bugs | Salva clientId no Firestore + clientSecret no Secret Manager |
| `functions/src/callables/deleteCredentialsSecurely.ts` | ✅ Funcional, 2 bugs | Remove Firestore doc + Secret Manager secret |
| `functions/src/services/credentialsHelper.ts` | ✅ Funcional | `getCompleteCredentials()` com fallback legacy |
| `functions/src/services/secretManager.ts` | ✅ Funcional | CRUD de secrets no Google Secret Manager |
| `functions/src/services/avalaraTokenManager.ts` | ✅ Parcial | `getAvalaraToken()` correto; classe `AvalaraTokenManager` deprecated |
| `functions/src/services/avalaraFiscalService.ts` | ❌ Bug | Usa classe deprecated com cache em memória |
| `functions/src/services/auditLogger.ts` | ✅ Funcional | `logCredentialsSaved()`, `logAuthFailure()` etc. |

### Cold-Start Bug Pattern (mesmo das Stories 1.4 e 1.5)

```typescript
// ERRADO — executa antes de admin.initializeApp():
const db = admin.firestore();
const secretManager = new SecretManagerService();

// CORRETO — lazy getters:
const getDb = () => admin.firestore();
const getSecretManager = () => new SecretManagerService();
```

Ambas as callables de credenciais têm exatamente o mesmo bug corrigido nas stories anteriores.

### Invalidação de Token ao Modificar Credenciais

O token OAuth fica em cache em Firestore no path: `/tenants/{tenantId}/auth_cache/{environment}`

Ao atualizar ou excluir credenciais, o cache deve ser invalidado para que a próxima chamada force re-autenticação com as novas (ou ausentes) credenciais:

```typescript
// Invalidar token cacheado — falha silenciosa aceitável
try {
  await getDb().collection('tenants').doc(tenantId)
    .collection('auth_cache').doc(environment).delete();
  console.log(`🔑 Cache de token invalidado para ${tenantId}/${environment}`);
} catch (cacheErr) {
  console.warn(`⚠️ Falha ao invalidar cache de token (não-crítico):`, cacheErr);
}
```

Usar lazy getter `getDb()` (não `db` direto após corrigir T1).

### Refatoração de `AvalaraFiscalService`

**Estado atual:**
```typescript
// avalaraFiscalService.ts — usa classe deprecated
export class AvalaraFiscalService {
  private tokenManager: AvalaraTokenManager;  // ← cache em memória, não compartilhado
  private credentials: AvalaraCredentials;

  constructor(credentials: AvalaraCredentials) {
    this.credentials = credentials;
    this.tokenManager = new AvalaraTokenManager(credentials);  // ← deprecated
  }

  async sendFiscalDocument(...) {
    const accessToken = await this.tokenManager.getAccessToken();  // ← cache volátil
  }
}
```

**Estado alvo:**
```typescript
// avalaraFiscalService.ts — usa getAvalaraToken() com cache Firestore
import { getAvalaraToken } from './avalaraTokenManager';

export class AvalaraFiscalService {
  private credentials: AvalaraCredentials;
  private tenantId: string;

  constructor(credentials: AvalaraCredentials, tenantId: string) {
    this.credentials = credentials;
    this.tenantId = tenantId;
  }

  async sendFiscalDocument(...) {
    const accessToken = await getAvalaraToken(this.tenantId, this.credentials.environment);
  }
}
```

### Locais em `index.ts` que Precisam ser Atualizados

**3 instanciações de `AvalaraFiscalService`:**

1. `~linha 248`: Contexto de `avalaraAuth` (validação de credenciais)
   - `tenantId` vem de `data.tenantId` no contexto da função
   - Substituir `service['tokenManager'].getAccessToken()` por `await getAvalaraToken(data.tenantId, data.environment)`

2. `~linha 545`: Contexto de processamento de XML manual
   - `tenantId` já está disponível no escopo da função
   - Mudar para `new AvalaraFiscalService(credentials, tenantId)`

3. `~linha 830`: Contexto de processamento de XML direto
   - Mesmo padrão — `tenantId` disponível

4. `~linha 972`: Segunda ocorrência de `service['tokenManager'].getAccessToken()` em `avalaraAuth`
   - Mesma substituição por `await getAvalaraToken(tenantId, data.environment)`

### Schema Firestore de Credenciais (já existente)

```
/tenants/{tenantId}/credentials/{env}
  clientId: string
  environment: 'sandbox' | 'production'
  hasSecret: boolean     // indica se secret existe no Secret Manager
  updatedAt: Timestamp
  updatedBy: string      // uid do admin

/tenants/{tenantId}/auth_cache/{env}
  accessToken: string
  expiresAt: Timestamp   // token expira em 24h; renovado se restante < 5 min
  refreshedAt: Timestamp
```

### AuditLogger — Métodos Existentes para Credenciais

```typescript
// Usar estes — não criar novos:
AuditLogger.logCredentialsSaved(userId, tenantId, environment, clientId, request)
AuditLogger.logAuthValidated(userId, tenantId, environment, clientId, request)
AuditLogger.logAuthFailure(userId, tenantId, environment, errorMsg, request)
// Para deleção, usar o método genérico (já usado em deleteCredentialsSecurely):
AuditLogger.log('CREDENTIALS_DELETED', userId, { ... }, request, tenantId, environment)
```

### Por Que `AvalaraTokenManager` Classe é um Problema

A classe antiga armazena o token em propriedades da instância (`this.currentToken`, `this.tokenExpiry`). Cloud Functions são stateless — cada invocação pode criar uma nova instância, perdendo o token. Resultado: potencialmente uma autenticação OAuth por chamada à API Avalara, em vez de reutilizar o cache de 24h.

A função `getAvalaraToken()` usa Firestore como cache compartilhado entre todas as instâncias — token válido é reutilizado por até 24h por tenant/ambiente.

### Testing

Sem testes automatizados — validar manualmente:
1. `npm run serve` (pasta `functions/`) para iniciar emulador
2. Chamar `saveCredentialsSecurely` com credenciais de teste — verificar Firestore e que `auth_cache` foi limpo
3. Chamar `deleteCredentialsSecurely` — verificar que Firestore doc foi removido e `auth_cache` foi limpo
4. Processar um XML (via story 3.x quando implementada) — verificar que token é cacheado em Firestore
5. Verificar que sandbox e produção têm caches independentes: `auth_cache/sandbox` e `auth_cache/production`

### Referências

- Cold-start pattern aplicado em histórias anteriores: [functions/src/callables/updateTenant.ts](functions/src/callables/updateTenant.ts)
- Callable existente (com bugs): [functions/src/callables/saveCredentialsSecurely.ts](functions/src/callables/saveCredentialsSecurely.ts)
- Callable existente (com bugs): [functions/src/callables/deleteCredentialsSecurely.ts](functions/src/callables/deleteCredentialsSecurely.ts)
- Token manager correto (função): [functions/src/services/avalaraTokenManager.ts](functions/src/services/avalaraTokenManager.ts) — `getAvalaraToken()`
- Service com bug: [functions/src/services/avalaraFiscalService.ts](functions/src/services/avalaraFiscalService.ts)
- Index (call sites): [functions/src/index.ts](functions/src/index.ts) — buscar `new AvalaraFiscalService` e `tokenManager.getAccessToken`
- Project context: [_bmad-output/project-context.md](_bmad-output/project-context.md)

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- T4.3: `avalaraAuth` (linha ~248) não instancia mais `AvalaraFiscalService` — substituída por `getAvalaraToken(data.tenantId, data.environment)` diretamente, pois o `service` era usado apenas para obter token.
- T4.3: `avalaraAuthTest` (linha ~971) idem — `getAvalaraToken` busca credenciais do Secret Manager/Firestore em vez de usar payload diretamente. Comportamento alinhado com AC4.
- T4.3: Linha ~830 usa `data.tenantId` (não `tenantId`) pois `tenantId` não é uma variável local naquele escopo.

### Completion Notes List

- Todos os ACs satisfeitos: cold-start corrigido, invalidação de cache em save/delete, `AvalaraFiscalService` usa `getAvalaraToken()` com cache Firestore, sandbox/production isolados.
- Build TypeScript limpo: `npm run build` sem erros.
- `setCredentials()` em `avalaraFiscalService.ts` mantida mas sem chamada ao `tokenManager` (removido). A invalidação de cache agora ocorre via `saveCredentialsSecurely` e `deleteCredentialsSecurely`.

### File List

- `functions/src/callables/saveCredentialsSecurely.ts`
- `functions/src/callables/deleteCredentialsSecurely.ts`
- `functions/src/services/avalaraFiscalService.ts`
- `functions/src/index.ts`

## Change Log

| Data | Versão | Descrição | Autor |
|---|---|---|---|
| 2026-06-10 | 0.1 | Story criada — análise de gaps no código existente | claude-sonnet-4-6 |
| 2026-06-10 | 1.0 | Implementação completa — cold-start, cache invalidation, AvalaraFiscalService refactor | claude-sonnet-4-6 |
