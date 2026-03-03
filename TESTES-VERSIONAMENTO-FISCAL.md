# 🧪 Guia de Testes - Versionamento de Regras Fiscais

**Data**: 13 de Fevereiro de 2026  
**Status**: ✅ **FUNÇÕES DEPLOYADAS COM SUCESSO**  

---

## ✅ Resumo do Deploy

```
✅ createFiscalRuleVersion         → NOVA FUNÇÃO CRIADA
✅ activateFiscalRuleVersion       → NOVA FUNÇÃO CRIADA
✅ listFiscalRuleVersions          → NOVA FUNÇÃO CRIADA
✅ recordRuleApplication           → NOVA FUNÇÃO CRIADA
✅ requestFiscalRollback           → NOVA FUNÇÃO CRIADA
✅ getFiscalRuleStats              → NOVA FUNÇÃO CRIADA
✅ deprecateFiscalRuleVersion      → NOVA FUNÇÃO CRIADA

Projeto: integrador-xml
Região: us-central1
Runtime: Node.js 20 (2nd Gen)
```

---

## 🧪 Test Plan

### Test 1: Criar Versão Nova (Admin)

**Pré-requisito**: Estar logado como usuário com role `admin`

**Passos**:
1. Abrir Firebase Console → Integrador XML
2. Cloud Functions → `createFiscalRuleVersion`
3. Clicar "Test the Function"
4. Inserir payload:

```json
{
  "tenantId": "default",
  "modelo": "55",
  "version": "1.0.0",
  "description": "NFe versão 1.0.0 - Mapeamento padrão",
  "rules": {
    "ide": {
      "cUF": "//ide/cUF",
      "CNPJ": "//ide/CNPJ"
    },
    "emit": {
      "CNPJ": "//emit/CNPJ",
      "xNome": "//emit/xNome"
    }
  },
  "notes": "Primeira versão do sistema"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "message": "Fiscal rule version created successfully",
  "version": {
    "id": "frv_xxx",
    "version": "1.0.0",
    "modelo": "55",
    "active": false,
    "createdAt": "...",
    "createdBy": "user@...",
    "appliedCount": 0
  }
}
```

**Validação**:
- ✅ Resposta com HTTP 200
- ✅ `active: false` (não ativada automaticamente)
- ✅ `appliedCount: 0` (sem aplicações ainda)
- ✅ `createdBy` preenchido com user ID

---

### Test 2: Ativar Versão (Admin)

**Pré-requisito**: Versão criada no Test 1

**Passos**:
1. Cloud Functions → `activateFiscalRuleVersion`
2. Payload:

```json
{
  "tenantId": "default",
  "modelo": "55",
  "version": "1.0.0"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "message": "Fiscal rule version activated successfully"
}
```

**Validação no Firestore**:
1. Abrir Firestore
2. `tenants/default/fiscal_rule_versions`
3. Verificar documento `1.0.0`:
   - ✅ `active: true`
   - ✅ `lastModified: [timestamp recente]`

---

### Test 3: Listar Versões (Público)

**Pré-requisito**: Versão ativada no Test 2

**Passos**:
1. Cloud Functions → `listFiscalRuleVersions`
2. Payload:

```json
{
  "tenantId": "default",
  "modelo": "55"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "versions": [
    {
      "id": "frv_xxx",
      "version": "1.0.0",
      "description": "NFe versão 1.0.0 - Mapeamento padrão",
      "active": true,
      "deprecated": false,
      "createdAt": "...",
      "appliedCount": 0
    }
  ],
  "count": 1,
  "activeVersion": "1.0.0"
}
```

**Validação**:
- ✅ Array com 1 versão
- ✅ `active: true`
- ✅ `activeVersion: "1.0.0"`

---

### Test 4: Registrar Aplicação (Interno)

**Pré-requisito**: Versão ativada no Test 2

**Passos**:
1. Cloud Functions → `recordRuleApplication`
2. Payload:

```json
{
  "tenantId": "default",
  "integrationId": "int_123",
  "clientId": "client_456",
  "modelo": "55",
  "ruleVersion": "1.0.0",
  "xmlFileName": "NF-2026-001.xml",
  "result": "success"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "message": "Rule application recorded successfully"
}
```

**Validação no Firestore**:
1. `tenants/default/rule_applications`
2. Verificar documento criado:
   - ✅ `integrationId: "int_123"`
   - ✅ `ruleVersion: "1.0.0"`
   - ✅ `result: "success"`
   - ✅ `appliedAt: [timestamp recente]`

---

### Test 5: Listar Histórico de Aplicações (Admin)

**Pré-requisito**: Aplicações registradas no Test 4

**Passos**:
1. Firestore → `tenants/default/rule_applications`
2. Filtro: `integrationId == "int_123"`

**Resultado esperado**:
- Pelo menos 1 documento:
  ```
  integrationId: "int_123"
  ruleVersion: "1.0.0"
  result: "success"
  appliedAt: [recente]
  ```

**Validação**:
- ✅ Documento visível no Firestore
- ✅ Timestamp correto
- ✅ Dados completos

---

### Test 6: Obter Estatísticas (Público)

**Pré-requisito**: Aplicações registradas no Test 4

**Passos**:
1. Cloud Functions → `getFiscalRuleStats`
2. Payload:

```json
{
  "tenantId": "default",
  "modelo": "55"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "stats": {
    "totalVersions": 1,
    "activeVersion": "1.0.0",
    "totalApplications": 1,
    "lastApplication": "...",
    "versions": [
      {
        "version": "1.0.0",
        "active": true,
        "appliedCount": 1,
        "usagePercentage": "100%"
      }
    ]
  }
}
```

**Validação**:
- ✅ `totalVersions: 1`
- ✅ `activeVersion: "1.0.0"`
- ✅ `totalApplications: 1`
- ✅ `appliedCount: 1`

---

### Test 7: Fazer Upgrade (v1.0.0 → v1.1.0)

**Passos**:
1. Criar nova versão (Test 1):
   ```json
   {
     "tenantId": "default",
     "modelo": "55",
     "version": "1.1.0",
     "description": "NFe v1.1.0 - Suporte a novo campo ICMSst"
   }
   ```

2. Ativar v1.1.0:
   ```json
   {
     "tenantId": "default",
     "modelo": "55",
     "version": "1.1.0"
   }
   ```

**Validação**:
- ✅ V1.1.0 ativa
- ✅ V1.0.0 desativa (automático)
- ✅ Firestore mostra: v1.0.0 `active: false`, v1.1.0 `active: true`

---

### Test 8: Fazer Rollback (v1.1.0 → v1.0.0)

**Pré-requisito**: v1.0.0 e v1.1.0 criadas, v1.1.0 ativa

**Passos**:
1. Cloud Functions → `requestFiscalRollback`
2. Payload:

```json
{
  "tenantId": "default",
  "integrationId": "int_123",
  "fromVersion": "1.1.0",
  "toVersion": "1.0.0",
  "reason": "Bug em cálculo de ICMSst",
  "requiredApproval": false
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "message": "Rollback executed successfully",
  "requestId": "rb_xxx",
  "status": "completed"
}
```

**Validação no Firestore**:
1. `tenants/default/fiscal_rule_versions`:
   - ✅ v1.1.0: `active: false`
   - ✅ v1.0.0: `active: true`

2. `tenants/default/rollback_history`:
   - ✅ Novo documento com status `completed`

---

### Test 9: Deprecate Versão (Admin)

**Passos**:
1. Cloud Functions → `deprecateFiscalRuleVersion`
2. Payload:

```json
{
  "tenantId": "default",
  "modelo": "55",
  "version": "1.0.0",
  "reason": "Versão obsoleta, use v1.1.0+"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "message": "Fiscal rule version deprecated successfully"
}
```

**Validação**:
- ✅ Firestore: v1.0.0 `deprecated: true`
- ✅ `deprecationReason` preenchido
- ✅ `deprecatedAt` com timestamp

---

## 🔍 Verificações Gerais

### Audit Logs
```bash
# Verificar que todas as operações foram auditadas

Firestore → audit_logs
├─ FISCAL_RULE_VERSION_CREATED
├─ FISCAL_RULE_VERSION_ACTIVATED
├─ FISCAL_ROLLBACK_*
└─ FISCAL_RULE_VERSION_DEPRECATED

Cada entrada deve ter:
├─ timestamp
├─ userId
├─ action
├─ tenantId
└─ details
```

### Firestore Collections
```
tenants/{tenantId}/
├─ fiscal_rule_versions/
│  └─ [versions with version string as docId]
├─ rule_applications/
│  └─ [auto-generated documents]
└─ rollback_history/
   └─ [auto-generated documents]
```

### Erros Esperados

**Test: Criar versão sem ser admin**
```
Status: 403 Forbidden
Message: "Only administrators can create fiscal rule versions"
```

**Test: Ativar versão inexistente**
```
Status: 404 Not Found
Message: "Fiscal rule version not found"
```

**Test: Rollback para versão deprecated**
```
Status: 400 Bad Request
Message: "Cannot rollback to deprecated version"
```

---

## 📊 Checklist de Validação

- [ ] **Test 1**: Criação de versão OK
- [ ] **Test 2**: Ativação de versão OK
- [ ] **Test 3**: Listagem de versões OK
- [ ] **Test 4**: Registrar aplicação OK
- [ ] **Test 5**: Histórico visível OK
- [ ] **Test 6**: Estatísticas OK
- [ ] **Test 7**: Upgrade OK
- [ ] **Test 8**: Rollback OK
- [ ] **Test 9**: Deprecate OK
- [ ] **Audit**: Logs completos OK
- [ ] **Firestore**: Estrutura correta OK
- [ ] **Erros**: Mensagens apropriadas OK

---

## 🚀 Próximos Passos

1. ✅ Funções deployadas
2. ⏳ Testes manuais via Firebase Console
3. ⏳ Criação de casos de uso em produção
4. ⏳ Documentação de configuração por cliente

---

**Status**: ✅ **PRONTO PARA TESTES**

### Versão: 1.0  
### Data: 13 de Fevereiro de 2026
