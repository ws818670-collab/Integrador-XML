# [P1] Rate Limiting por Usuário/Tenant - Implementação

## 📋 Resumo

Sistema de rate limiting que previne abuso de recursos por usuário e tenant.

Cada operação tem limite diferente:
- **Upload**: 100/hora
- **Processamento**: 50/hora  
- **Reprocessamento**: 20/hora

---

## ⚙️ Como Funciona

### Armazenamento
```
Firestore: rate_limits/{userId-tenantId-action}/
├── userId: string
├── tenantId: string
├── action: 'upload' | 'process' | 'reprocess'
├── count: number (tentativas nesta hora)
├── resetAt: Timestamp (quando reseta para próxima hora)
├── createdAt: Timestamp
└── lastAccessAt: Timestamp
```

### Mecanismo
```
1. Usuário faz operação (upload, process, reprocess)
2. RateLimiter.checkAndIncrement() é chamado
3. Transação Firestore atômica:
   ✅ Lê contador hourly
   🔄 Se expirou (hora anterior) → reset para 1
   🔄 Se na mesma hora → incrementa
   ❌ Se vai exceder limite → lança HttpsError
4. Operação continua se passou ou falha se excedeu
```

### Transação Atômica
```typescript
await db.runTransaction(async (tx) => {
  const doc = await tx.get(limitRef);
  
  if (doc.exists && resetAt > now) {
    // Mesma hora: incrementar
    const newCount = data.count + 1;
    
    if (newCount > config.maxPerHour) {
      // EXCEDIDO
      return { exceeded: true };
    }
    
    tx.update(limitRef, { count: newCount });
  } else {
    // Hora nova: resetar para 1
    tx.set(limitRef, { count: 1, resetAt: nextHour });
  }
});
```

---

## 🚫 Erros Retornados

### Quando excede limite
```
HTTP 429 - resource-exhausted
Code: 'resource-exhausted'

Mensagens específicas:
- Upload: "Limite de upload excedido: máximo 100 uploads por hora"
- Process: "Limite de processamento excedido: máximo 50 processamentos por hora"
- Reprocess: "Limite de reprocessamento excedido: máximo 20 reprocessamentos por hora"
```

---

## 📊 Limites Configurados

| Operação | Limite | Resetá | Motivo |
|----------|--------|---------|--------|
| **Upload** | 100/hora | A cada hora | Evitar spam de XMLs |
| **Processamento** | 50/hora | A cada hora | Evitar abuso de API Avalara |
| **Reprocessamento** | 20/hora | A cada hora | Recuperação controlada de falhas |

### Justificativa
- **Upload**: Alto (100) - upload é rápido, light-weight
- **Process**: Médio (50) - consome API Avalara, mais pesado
- **Reprocess**: Baixo (20) - recuperação de falhas, menos crítico

---

## 🔍 Endpoints Auxiliares (Admin)

### Ver Status de Rate Limit
```typescript
const status = await RateLimiter.getStatus(
  userId: string,
  tenantId: string,
  action?: 'upload' | 'process' | 'reprocess'
);

// Retorna:
[
  {
    action: 'upload',
    count: 45,
    limit: 100,
    remaining: 55,
    resetAt: Date,
    lastAccess: Date
  }
]
```

### Reset Manual (Admin)
```typescript
await RateLimiter.resetLimit(
  userId: string,
  tenantId: string,
  action?: 'upload' | 'process' | 'reprocess'
);
```

### Auditar Atividade Suspeita
```typescript
const suspicious = await RateLimiter.auditSuspiciousActivity(
  tenantId: string,
  hoursBack?: number // default: 24
);

// Retorna usuários usando >80% do limite
[
  {
    userId: 'user123',
    action: 'upload',
    count: 95,
    limit: 100,
    percentage: 95,    // 95% do limite
    isSuspicious: true // >80%
  }
]
```

---

## 🔒 Segurança

### Proteções Implementadas

1. **Isolamento por Tenant**
   - Contador é `{userId-tenantId-action}`
   - Usuário não consegue abrir limite de outro tenant

2. **Isolamento por Ação**
   - Limite de upload não afeta limite de processamento
   - Cada operação tem seu próprio contador

3. **Transação Atômica**
   - Impossível race condition
   - Firestore garante consistent read-modify-write

4. **Timestamp Servidor**
   - Reset é baseado em `resetAt` do Firestore (não timestamp cliente)
   - Impossível manipular clock do cliente

5. **Sem Caches em Memória**
   - Cada check vai ao Firestore
   - Garante contadores sempre atualizados

---

## 📈 Cenários

### Cenário 1: Usuário Normal
```
13:00 - Upload 1 ✅ (count: 1/100)
13:05 - Upload 2 ✅ (count: 2/100)
13:10 - Processo ✅ (count: 1/50)
...
14:00 - Upload 101 ❌ RATE LIMITED (count teria sido 101/100)
        → "Limite de upload excedido"
14:01 - Upload 102 ✅ (count: 1/100 - RESET porque passou de hora)
```

### Cenário 2: Ataque de Abuso
```
13:00 - Upload 1 ✅ (count: 1/100)
13:00 - Upload 2 ✅ (count: 2/100)
13:00 - Upload 3 ✅ (count: 3/100)
...
13:00 - Upload 100 ✅ (count: 100/100)
13:00 - Upload 101 ❌ BLOQUEADO
13:00 - Upload 102 ❌ BLOQUEADO (ainda conta < 101)
...
14:00 - Upload 101 ✅ (count: 1/100 - novo ciclo de hora)
```

### Cenário 3: Multi-tenant
```
Usuário A no Tenant X:
  - uploadXML (count: 50/100)
  
Usuário A no Tenant Y:
  - uploadXML (count: 10/100)  ← Contador separado!
  
Usuário B no Tenant X:
  - uploadXML (count: 30/100)  ← Contador separado!
```

---

## 🛠️ Exemplo de Integração

```typescript
// Em uploadXML
export const uploadXML = functions.https.onCall(async (request) => {
  try {
    // ... validações ...
    
    await requireTenantAccess(tenantId, request.auth);
    
    // ⏱️ RATE LIMITING (obrigatório)
    await RateLimiter.checkAndIncrement(
      request.auth.uid,      // Quem
      data.tenantId,         // Em qual tenant
      'upload'               // Qual operação
    );
    // Se exceder, lança HttpsError 429 automaticamente!
    
    // ... resto do código ...
  }
});
```

---

## 🔔 Monitoração

### Query para Encontrar Abusadores
```typescript
// Usuários acima de 80% do limite nas últimas 24h
const suspicious = await RateLimiter.auditSuspiciousActivity(
  'tenant123',
  24  // últimas 24 horas
);

suspicious.forEach(user => {
  console.log(`⚠️ ${user.userId} está usando ${user.percentage}% do limite de ${user.action}`);
});
```

### Firestore Composite Index
```
Collection: rate_limits
Filters:
  - tenantId (Ascending)
  - lastAccessAt (Descending)
Status: Auto-created if needed
```

---

## 💡 Future Improvements

### Fase 2: Alertas em Tempo Real
```typescript
if (percentage > 80) {
  await AlertService.notifyAdmin(`
    ⚠️ ${userId} está usando 80% do limite de ${action} no tenant ${tenantId}
  `);
}
```

### Fase 3: Rate Limiting Dinâmico
```typescript
// Aumentar limite para usuários VIP
const customLimits = {
  'vip-user-123': {
    upload: 500,    // 5x default
    process: 250    // 5x default
  }
};
```

### Fase 4: Backoff Exponencial
```typescript
// Punir usuários que tentam abuser
// 1ª tentativa fallida: bloqueia por 1min
// 2ª tentativa fallida: bloqueia por 5min
// 3ª tentativa fallida: bloqueia por 1h
```

---

## ✅ Status de Implementação

- [x] RateLimiter service criado
- [x] Integrado em uploadXML (100/hora)
- [x] Integrado em processXMLManual (50/hora)
- [x] Integrado em reprocessIntegration (20/hora)
- [x] Transação Firestore atômica
- [x] Isolamento por tenant
- [x] Timestamp servidor (reset automático por hora)
- [x] Endpoints auxiliares (getStatus, resetLimit, auditSuspiciousActivity)
- [x] Deployed em produção

---

## 🚀 Deploy Status

✅ 12 Cloud Functions atualizadas com rate limiting
✅ RateLimiter integrado
✅ Hosted: https://integrador-xml.web.app

**Data**: 12/02/2026

