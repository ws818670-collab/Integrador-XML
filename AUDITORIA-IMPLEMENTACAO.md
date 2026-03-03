# [P1] Auditoria de Ações Sensíveis - Implementação

## 📋 Resumo

Sistema completo de auditoria que registra todas as ações sensíveis no backend (Cloud Functions) de forma centralizada. Cada ação é logada com:

- **Quem**: userId (UID do Firebase)
- **O que**: Ação realizada (CREDENTIALS_SAVED, USER_CREATED, etc)
- **Quando**: Timestamp precisão servidor
- **Onde**: Tenant e ambiente (sandbox/production)
- **Detalhes**: Contexto específico da ação

---

## 🔐 Ações Auditadas

### 1. Credenciais
```
✅ CREDENTIALS_SAVED
   - Quando: saveCredentialsSecurely()
   - O que: Cliente salvo, tenantId, ambiente
   - Onde: audit_logs + tenants/{tenantId}/audit_logs

✅ AUTH_VALIDATED  
   - Quando: Autenticação bem-sucedida em avalaraAuth()
   - O que: Validação de credenciais passou
   - Onde: audit_logs + tenants/{tenantId}/audit_logs

✅ AUTH_FAILURE
   - Quando: Autenticação falha
   - O que: Motivo da falha
   - Onde: audit_logs + tenants/{tenantId}/audit_logs
```

### 2. Usuários
```
✅ USER_CREATED
   - Quando: createUserSecurely()
   - O que: Email, role, clientIds assinalados
   - Por: Admin que criou
   - Onde: audit_logs (root - admin-only)
```

### 3. Produção
```
✅ PRODUCTION_EXECUTION
   - Quando: XML processado em ambiente PRODUCTION
   - O que: Modelo (55/57), filePath, integrationId
   - Por: Usuário que disparou
   - Onde: audit_logs + tenants/{tenantId}/audit_logs
```

### 4. Gerenciamento
```
✅ LOGS_DELETED
   - Quando: clearOldLogs()
   - O que: Quantidade de logs deletados
   - Onde: audit_logs + tenants/{tenantId}/audit_logs

✅ INTEGRATION_REPROCESSED
   - Quando: reprocessIntegration()
   - O que: LogId reprocessado, motivo
   - Onde: audit_logs + tenants/{tenantId}/audit_logs

✅ JSON_EXTRACTED
   - Quando: getSignedUrl() (extrair JSON do Storage)
   - O que: FilePath do arquivo extraído
   - Onde: audit_logs + tenants/{tenantId}/audit_logs (apenas tenant-scoped)
```

---

## 🗂️ Estrutura Firestore

### Collections

#### `audit_logs` (root - Admin only)
```typescript
{
  action: string;           // e.g., 'USER_CREATED', 'PRODUCTION_EXECUTION'
  timestamp: Timestamp;     // Data/hora da ação
  userId: string;           // UID do Firebase (quem fez)
  tenantId?: string;        // Tenant afetado (se aplicável)
  environment?: 'sandbox' | 'production';
  details: {
    clientId?: string;
    email?: string;
    role?: string;
    deletedCount?: number;
    integrationId?: string;
    filePath?: string;
    oldEnvironment?: string;
    newEnvironment?: string;
    modelo?: '55' | '57';
    reason?: string;
    message?: string;
    error?: string;
  };
  ipAddress?: string;       // IP do cliente
  userAgent?: string;       // Browser/user-agent
}
```

#### `tenants/{tenantId}/audit_logs`
```typescript
// Mesmo schema que root audit_logs
// Contém apenas logs de ações daquele tenant
```

---

## 📊 Exemplos de Logs

### Exemplo 1: Credenciais Salvas
```json
{
  "action": "CREDENTIALS_SAVED",
  "timestamp": 1707830400000,
  "userId": "user123",
  "tenantId": "elera-tenant",
  "environment": "sandbox",
  "details": {
    "clientId": "avalara-client-id",
    "message": "Credenciais salvas para sandbox"
  },
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0..."
}
```

### Exemplo 2: Usuário Criado
```json
{
  "action": "USER_CREATED",
  "timestamp": 1707830500000,
  "userId": "admin-user",
  "details": {
    "email": "operator@company.com",
    "role": "user",
    "assignedClients": ["elera-tenant", "other-client"],
    "message": "Novo usuário criado: operator@company.com"
  },
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0..."
}
```

### Exemplo 3: Execução em Produção 🚨
```json
{
  "action": "PRODUCTION_EXECUTION",
  "timestamp": 1707830600000,
  "userId": "user123",
  "tenantId": "elera-tenant",
  "environment": "production",
  "details": {
    "modelo": "55",
    "filePath": "elera-tenant/nfe-55/xml-upload/document.xml",
    "integrationId": "int-123456789",
    "message": "XML (Modelo 55) enviado para PRODUÇÃO"
  },
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0..."
}
```

---

## 🔍 Queries Úteis

### Encontrar todas ações de um usuário
```typescript
db.collection('audit_logs')
  .where('userId', '==', 'user123')
  .orderBy('timestamp', 'desc')
  .get()
```

### Auditar ações em produção
```typescript
db.collection('audit_logs')
  .where('environment', '==', 'production')
  .orderBy('timestamp', 'desc')
  .get()
```

### Verificar criações de usuário
```typescript
db.collection('audit_logs')
  .where('action', '==', 'USER_CREATED')
  .orderBy('timestamp', 'desc')
  .get()
```

### Auditar um tenant específico
```typescript
db.collection('tenants')
  .doc('elera-tenant')
  .collection('audit_logs')
  .orderBy('timestamp', 'desc')
  .get()
```

### Logs de falha de autenticação
```typescript
db.collection('audit_logs')
  .where('action', '==', 'AUTH_FAILURE')
  .orderBy('timestamp', 'desc')
  .get()
```

---

## ⚙️ Implementação Técnica

### Serviço Principal: `AuditLogger`

```typescript
// Location: functions/src/services/auditLogger.ts

class AuditLogger {
  // Método genérico de log
  static async log(
    action: string,
    userId: string,
    details: any,
    request?: any,
    tenantId?: string,
    environment?: 'sandbox' | 'production'
  ): Promise<void>

  // Métodos específicos
  static async logCredentialsSaved(...)
  static async logAuthValidated(...)
  static async logAuthFailure(...)
  static async logUserCreated(...)
  static async logProductionExecution(...)
  static async logLogsDeleted(...)
  static async logReprocessing(...)
  static async logJSONExtracted(...)
}
```

### Integração nas Cloud Functions

Cada função sensível inclui:

```typescript
await AuditLogger.logCredentialsSaved(
  request.auth.uid,      // Quem
  tenantId,              // Onde
  environment,           // Em qual ambiente
  clientId,              // O que
  request                // Headers: IP, user-agent
);
```

---

## 📈 Segurança dos Logs

1. **Separação Root/Tenant**
   - Logs root (`audit_logs`) = admin-only
   - Logs por tenant = tenant members podem ver seus próprios
   - Firestore Rules enforzam isolamento

2. **Imutabilidade**
   - Logs apenas ADD, nunca UPDATE/DELETE
   - Timestamp servidor (não cliente)
   - userId do token autenticado

3. **Informações Sensáveis**
   - ❌ clientSecret NUNCA é logado
   - ✅ clientId e environment são logados (não-sensíveis)
   - ✅ Email é logado (necessário para rastreabilidade)
   - ✅ IP e user-agent (opcional, para análise)

---

## 🔔 Alertas Recomendados

Para implementar em fase 2:

```typescript
// Alertar em:
1. Qualquer ação em PRODUCTION
2. Múltiplas falhas de autenticação
3. Criação de usuário com role=admin
4. Mudança de ambiente
5. Exclusão em massa de logs
```

---

## 📝 Retenção

**Política de retenção recomendada:**
- Logs root: 180 dias (6 meses)
- Logs por tenant: 90 dias (3 meses)
- Implementar via Cloud Tasks/Cleanup função

---

## ✅ Checklist Implementado

- [x] AuditLogger service criado
- [x] Credenciais (save/auth validado/falha)
- [x] Usuários (create)
- [x] Produção (execution logging)
- [x] Gerenciamento (delete/reprocess/extract)
- [x] IP/User-Agent capturados
- [x] Separação root/tenant
- [x] Deployed em produção

---

## 🚀 Deploy Status

✅ 12 Cloud Functions atualizadas
✅ AuditLogger integrado
✅ Firestore collections ready
✅ Hosted: https://integrador-xml.web.app

**Data**: 12/02/2026

