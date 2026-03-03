# [P1] Idempotência de Integrações - SHA256 XML Deduplicação

**Data**: 12/02/2026  
**Status**: ✅ **IMPLEMENTADO E EM PRODUÇÃO**

---

## 📋 Resumo

Implementação de sistema de idempotência para evitar duplicação de processamento de XMLs:

- ✅ Hash SHA256 do (XML + tenantId + modelo)
- ✅ Verificação automática antes de processar
- ✅ Retorno de resultado anterior se XML já foi processado
- ✅ Contador de tentativas de reprocessamento
- ✅ TTL automático (30 dias)
- ✅ Auditoria de tentativas idempotentes
- ✅ Integrado em `processXMLManual` e `processXMLDirect`

---

## 🔐 Como Funciona

### 1. Cálculo de Hash

```typescript
hash = SHA256(xmlContent + '|' + tenantId + '|' + modelo)
```

**Exemplo:**
```
xmlContent: "<?xml version='1.0'?>...<nfe>..."
tenantId: "8hL1SuwXKH6c0a9KPEx7"
modelo: "55"
hash: "3f7c92a8b4d1e9f2c5a3b7d8e1f2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9"
```

---

### 2. Fluxo de Verificação

```
1. Usuário envia XML para processamento
   ↓
2. Sistema calcula hash(XML + tenantId + modelo)
   ↓
3. Verifica se hash existe em Firestore
   ├─→ SIM: XML já processado (idempotente)
   │        ├─ Retorna resultado anterior
   │        ├─ Incrementa contador de reprocessamento
   │        └─ Log de auditoria
   │
   └─→ NÃO: Primeiro processamento
            ├─ Processa XML (XML→JSON→Avalara)
            ├─ Salva hash com resultado em Firestore
            └─ Expira em 30 dias
```

---

## 📊 Storage de Idempotência

### Collection: `tenants/{tenantId}/idempotency_keys/{hash}`

```typescript
interface IdempotencyKey {
  hash: string;                        // SHA256 completo
  xmlHash: string;                     // Hash do XML
  tenantId: string;
  modelo: '55' | '57';
  status: 'success' | 'error';
  result?: {                           // se status = success
    integrationId: string;
    statusCode: number;
    json?: any;
  };
  error?: string;                      // se status = error
  createdAt: Timestamp;                // UTC
  expiresAt: Timestamp;                // +30 dias
  retryCount: number;                  // tentativas de reprocessamento
  lastRetryAt?: Timestamp;
}
```

**Exemplo em Firestore:**

```json
{
  "hash": "3f7c92a8b4d1e9f2c5a3b7d8e1f2c3d4...",
  "xmlHash": "abcd1234...",
  "tenantId": "8hL1SuwXKH6c0a9KPEx7",
  "modelo": "55",
  "status": "success",
  "result": {
    "integrationId": "10001456",
    "statusCode": 200,
    "json": { "codigoEmpresa": "123456", ... }
  },
  "createdAt": "2026-02-12T14:30:45.123Z",
  "expiresAt": "2026-03-14T14:30:45.123Z",
  "retryCount": 2,
  "lastRetryAt": "2026-02-12T15:45:30.456Z"
}
```

---

## 🔧 Implementação

### Arquivo: `functions/src/services/idempotencyManager.ts`

**Métodos disponíveis:**

#### 1. `calculateHash(xmlContent, tenantId, modelo): string`
```typescript
// Calcula hash SHA256
const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, '55');
// → "3f7c92a8b4d1..."
```

#### 2. `checkIdempotency(tenantId, hash): Promise<{found, data}>`
```typescript
// Verifica se XML já foi processado
const result = await IdempotencyManager.checkIdempotency(tenantId, hash);

if (result.found) {
  console.log('XML já processado em:', result.data?.createdAt);
  console.log('Tentativas:', result.data?.retryCount);
}
```

#### 3. `saveSuccess(tenantId, hash, xmlContent, modelo, result)`
```typescript
// Salva resultado bem-sucedido
await IdempotencyManager.saveSuccess(
  tenantId,
  hash,
  xmlContent,
  modelo,
  {
    integrationId: "10001456",
    statusCode: 200
  }
);
```

#### 4. `incrementRetryCount(tenantId, hash)`
```typescript
// Incrementa contador de tentativas
await IdempotencyManager.incrementRetryCount(tenantId, hash);
```

#### 5. `cleanupExpired(tenantId): Promise<number>`
```typescript
// Remove chaves expiradas (>30 dias)
const deleted = await IdempotencyManager.cleanupExpired(tenantId);
console.log(`${deleted} chaves limpas`);
```

---

## 📍 Integração nos Endpoints

### 1. `processXMLDirect` (Firebase Callable)

```typescript
export const processXMLDirect = functions.https.onCall(async (request) => {
  // ... validações ...

  // ✅ Calcular hash
  const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);
  logs.push(`🔐 Hash: ${hash.substring(0, 16)}...`);

  // ✅ Verificar idempotência
  const idempotency = await IdempotencyManager.checkIdempotency(tenantId, hash);
  if (idempotency.found) {
    logs.push(`♻️ XML já processado (idempotente)`);
    await IdempotencyManager.incrementRetryCount(tenantId, hash);
    
    // Audit log
    await AuditLogger.logIdempotentRetry(tenantId, userId, modelo, hash, 'success');
    
    // Retornar resultado anterior
    return {
      success: true,
      isIdempotent: true,
      integrationId: idempotency.data.result?.integrationId
    };
  }

  // ✅ Processar normalmente
  // ... XML → JSON → Avalara ...

  // ✅ Salvar com idempotência
  await IdempotencyManager.saveSuccess(
    tenantId, hash, xmlContent, modelo,
    { integrationId, statusCode, json }
  );

  return { success: true, integrationId, logs };
});
```

### 2. `processXMLManual` (em index.ts)

Mesma lógica, mas XML vem do Storage:

```typescript
// Obter XML do Storage
const xmlContent = await storageService.getXML(filePath);

// ✅ Calcular hash
const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);

// ✅ Verificar idempotência
const idempotency = await IdempotencyManager.checkIdempotency(tenantId, hash);
if (idempotency.found) {
  // ... retornar resultado anterior ...
}

// ✅ Processar
// ...

// ✅ Salvar resultado
await IdempotencyManager.saveSuccess(...);
```

---

## 📋 Auditoria Integrada

### Novo método em `AuditLogger`

```typescript
static async logIdempotentRetry(
  tenantId: string,
  userId: string,
  modelo: string,
  hash: string,
  previousStatus: 'success' | 'error'
): Promise<void>
```

**Log criado em:**
- `audit_logs/` (admin-only)
- `tenants/{tenantId}/audit_logs/` (scoped)

**Conteúdo:**
```json
{
  "action": "IDEMPOTENT_RETRY",
  "userId": "user123",
  "tenantId": "8hL1SuwXKH6c0a9KPEx7",
  "details": {
    "modelo": "55",
    "hash": "3f7c92a8b4d1...",
    "previousStatus": "success",
    "message": "Tentativa de reprocessamento de XML já processado com sucesso"
  },
  "timestamp": "2026-02-12T14:35:20.456Z"
}
```

---

## 🎯 Casos de Uso

### Caso 1: Upload Duplicado (por acidente)

```
Usuário 1: Upload XML → Hash: abc123 → Integração ID: 10001456 ✅
        ↓ (problema de conexão)
Usuário 1: Retry upload mesmoXML → Hash: abc123 (idêntico)
        ↓ Verificação
Sistema: Encontrou abc123 em idempotency_keys
        ↓ Resultado
Retorna: ID 10001456, isIdempotent: true
Resultado: XML processado UMA VEZ (evita duplicata) ✅
```

### Caso 2: Reprocessamento de Erros

```
Usuário: Upload XML modelo 55 → Falha de conexão Avalara ❌
        ↓ (50 tentativas de polling)
Usuário: Tenta novamente (mesmo XML)
        ↓ Verificação
Sistema: Encontrou hash com status = 'error'
        ↓ Resultado
Retorna: Erro anterior + isIdempotent: true
Resultado: Log de reprocessamento, sem nova tentativa ✅
```

### Caso 3: XML Modificado (novo processamento)

```
Usuário: Upload XML modelo 55 v1 → Hash: abc123...
        ↓ (modifica XML)
Usuário: Upload XML modelo 55 v2 → Hash: xyz789... (DIFERENTE!)
        ↓ Verificação
Sistema: Hash xyz789 não encontrado
        ↓ Processamento
Processa novo XML (não idempotente)
Salva com hash xyz789
Resultado: 2 XMLs processados (correto) ✅
```

---

## ⏱️ Ciclo de Vida

```
1. XML enviado              → Timestamp: agora
2. Hash calculado e salvo   → createdAt = agora
3. Expiration set           → expiresAt = agora + 30 dias
4. Tentativas reprocessadas → retryCount++, lastRetryAt = agora
5. Após 30 dias             → Firestore TTL deleta automaticamente
```

**Cleanup Manual (opcional):**
```typescript
const deleted = await IdempotencyManager.cleanupExpired(tenantId);
console.log(`Removidas chaves expiradas: ${deleted}`);
```

---

## 🔒 Segurança

### Rate Limiting + Idempotência

```
User A: Upload 100 XMLs diferentes
         → 100 hashes diferentes
         → Rate limit: 100/hr ✅

User B: Upload 1 XML 50x
         → 1 hash idêntico x50
         → Rate limit: 50/hr
         → Todas retornam resultado idempotente (nem conta?) 
           Nota: Atualmente RateLimiter é verificado ANTES de idempotência
           → Se atingir limite, falha ANTES de idempotência
```

**Nota**: Rate limiting é aplicado ANTES de idempotência:
```
1. Verificar rate limit ← PRIMEIRO
2. Se passou → Verificar idempotência
3. Se idempotente → Retorna resultado
4. Se novo → Processar e contar para rate limit
```

### Prevenção de Hash Collision

SHA256 tem 2^256 possibilidades. Probabilidade de colisão:
- 1 em 10^77 com 1 bilhão de XMLs
- Praticamente impossível (hash function criptográfica)

---

## 📈 Benefícios

| Benefício | Descrição |
|-----------|-----------|
| **Deduplicação** | Evita processar XML duplicado |
| **Idempotência** | Requisições repetidas retornam resultado consistente |
| **Economia** | Não chama Avalara para XM já processado |
| **Auditoria** | Registra tentativas de reprocessamento |
| **TTL automático** | Limpeza de dados antigos (30 dias) |
| **Retry safety** | Pode fazer retry sem risco de duplicata |

---

## 📊 Monitoring

### Queries Firestore

**Ver todas as chaves idempotentes de um tenant:**
```
Collection: tenants/{tenantId}/idempotency_keys
where status == 'success' limit 100
```

**Ver tentativas de reprocessamento:**
```
Collection: tenants/{tenantId}/audit_logs
where action == 'IDEMPOTENT_RETRY' orderBy timestamp desc limit 50
```

**Ver XMLs com erro:**
```
Collection: tenants/{tenantId}/idempotency_keys
where status == 'error' limit 100
```

---

## 🧪 Teste Manual

### Teste 1: Upload duplicado

```bash
# Terminal 1
curl -X POST http://localhost:5001/integrador-xml/us-central1/processXMLDirect \
  -H "Authorization: Bearer TOKEN" \
  -d '{"xmlContent":"...", "tenantId":"test", "modelo":"55"}'
# → integrationId: "10001456"

# Terminal 2 (mesmo XML)
curl -X POST http://localhost:5001/integrador-xml/us-central1/processXMLDirect \
  -H "Authorization: Bearer TOKEN" \
  -d '{"xmlContent":"...", "tenantId":"test", "modelo":"55"}'
# → integrationId: "10001456", isIdempotent: true ✅
```

### Teste 2: Verificar audit log

```
1. Firestore Console
2. Database → tenants/{tenantId}/audit_logs
3. Procurar por action = "IDEMPOTENT_RETRY"
4. Verificar timestamp e retryCount
```

### Teste 3: XML modificado

```bash
# Modificar XML (ex: adicionar espaço)
curl -X POST ... -d '{"xmlContent":"... ", "tenantId":"test", "modelo":"55"}'
# → Hash diferente, processo novo ✅
```

---

## ✅ Deploy

- ✅ `functions/src/services/idempotencyManager.ts` (211 linhas)
- ✅ `functions/src/services/auditLogger.ts` (método `logIdempotentRetry` adicionado)
- ✅ `functions/src/callables/processXMLDirect.ts` (idempotência integrada)
- ✅ `functions/src/index.ts` (processXMLManual com idempotência)
- ✅ Build: ✅ Sucesso (sem erros)
- ✅ Deploy: ✅ Completo

---

## 📚 Referências

- [SHA256 Hash](https://en.wikipedia.org/wiki/SHA-2)
- [Idempotency Patterns](https://en.wikipedia.org/wiki/Idempotence)
- [Firestore TTL](https://cloud.google.com/firestore/docs/ttl)
- [Firebase Transactions](https://firebase.google.com/docs/firestore/manage-data/transactions)

---

**Atualizado**: 12/02/2026  
**Status**: ✅ PRONTO PARA PRODUÇÃO
