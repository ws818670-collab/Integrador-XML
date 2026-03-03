# [P0] Reorganização Definitiva - Estrutura Multi-Tenant

**Data**: 12/02/2026  
**Prioridade**: P0 (Crítica)  
**Status**: 🔄 EM PROGRESSO

---

## 1. Auditoria da Estrutura Atual

### ✅ Padrão Multi-Tenant IMPLEMENTADO
```
tenants/{tenantId}/
├── integration_logs/              ✅ OK
├── credentials/                   ✅ OK  
├── idempotency_keys/              ✅ OK
├── integration_states/            ✅ OK
├── queued_tasks/                  ✅ OK
└── audit_logs/                    ✅ OK
```

### ⚠️ Inconsistências Identificadas

#### 1. Coleções Globais Ainda Existentes
```
❌ /credentials/{userId}            → Deveria ser /tenants/{tenantId}/credentials/{environment}
❌ /integration_logs (raiz)          → Deveria ser /tenants/{tenantId}/integration_logs
❌ /mapping_versions (possível)      → Deveria ser /tenants/{tenantId}/mapping_versions
```

#### 2. Storage Paths Inconsistentes
```
❌ /nfe-55/{fileName}               → Deveria ser /{tenantId}/nfe-55/{fileName}
❌ /nfe-57/{fileName}               → Deveria ser /{tenantId}/nfe-57/{fileName}
```

#### 3. Audit Logging Parcial
```
/tenants/{tenantId}/audit_logs      ✅ Existente
/audit_logs (global)?               ❓ Possível inconsistência
```

#### 4. Rate Limiter Sem Tenant
```
RateLimiter.checkAndIncrement(userId, tenantId, operation)
Possível: Falta de tenant-scoping no armazenamento interno do rate limiter
```

#### 5. Serviços com Helpers Personalizados
```
tenantCollection(tenantId, collectionName)  ✅ Centralizado
tenantDoc(tenantId, collectionName, docId)  ✅ Centralizado
getDb()                                     ✅ Centralizado
```

---

## 2. Padrão Definitivo (FINAL)

### 📦 Firestore Collections - ESTRUTURA CANÔNICA

```
DATABASE:
  tenants/                                          [Coleção raiz]
  └── {tenantId}/                                   [Tenant document]
      ├── metadata/
      │   └── {tenantId}                            [Nome, plano, status]
      │
      ├── credentials/                              [Credenciais Avalara]
      │   ├── sandbox                               [Credenciais sandbox]
      │   ├── production                            [Credenciais production]
      │   └── _config                               [Metadados de cred]
      │
      ├── integration_logs/                         [Histórico de processamentos]
      │   ├── {logId}                               [Log individual]
      │   └── _metrics                              [Resumo por dia/período]
      │
      ├── integration_states/                       [Estado da máquina]
      │   ├── {integrationId}                       [Estado atual]
      │   └── {integrationId}/history/{sequenceN}   [Histórico de transições]
      │
      ├── idempotency_keys/                         [Deduplicação SHA256]
      │   └── {xmlHash}                             [Hash do XML]
      │
      ├── queued_tasks/                             [Cloud Tasks queue]
      │   └── {integrationId}                       [Info da tarefa]
      │
      ├── audit_logs/                               [Auditoria tenant-scoped]
      │   ├── {logId}                               [Log individual]
      │   └── _summary                              [Resumo por mês]
      │
      ├── mapping_versions/                         [Mapeamento XML->JSON]
      │   ├── {versionId}                           [Versão do mapping]
      │   └── active/{modeloId}                     [Versão ativa por modelo]
      │
      ├── rate_limits/                              [Rate limiting]
      │   ├── users/{userId}/operations/{operation} [Limite por op]
      │   └── _config/{maxLimit}                    [Config global]
      │
      ├── api_keys/                                 [Chaves API tenant]
      │   └── {keyId}                               [Chave individual]
      │
      └── webhooks/                                 [Webhooks do tenant]
          └── {webhookId}                           [Webhook config]

---

ADMIN (Global - não tenant-scoped):
  _admin/
  ├── audit_logs/                                   [Auditoria global (DELETE)]
  ├── users/                                        [User registry]
  ├── tenants/                                      [Tenant registry]
  └── system_config/                                [Config global]
```

### 💾 Cloud Storage - ESTRUTURA CANÔNICA

```
BUCKET:
  {tenantId}/                                       [Tenant bucket prefix]
  ├── nfe-55/                                       [NFe Modelo 55]
  │   ├── xml-enviados/                            [XMLs processados]
  │   │   └── {fileName}_{timestamp}.xml
  │   ├── json-enviados/                           [JSONs resultantes]
  │   │   └── {fileName}_{timestamp}.json
  │   ├── responses/                               [Respostas Avalara]
  │   │   └── {fileName}_{timestamp}.response.json
  │   └── failed/                                  [Processamentos falhados]
  │       └── {fileName}_{timestamp}.error.txt
  │
  ├── nfe-57/                                       [CTe Modelo 57]
  │   ├── xml-enviados/
  │   ├── json-enviados/
  │   ├── responses/
  │   └── failed/
  │
  ├── uploads/                                      [XMLs temporários enviados]
  │   └── {fileName}_{timestamp}_{randomId}.xml     [Aguardando processamento]
  │
  ├── quarantine/                                   [XMLs rejeitados/suspeitos]
  │   ├── invalid-xml/
  │   ├── oversized/
  │   └── suspicious/
  │
  └── backups/                                      [Backups e arquivos históricos]
      └── {date}/
          ├── nfe-55/
          └── nfe-57/
```

---

## 3. Mapeamento: Atual → Final

### Firestore Migrations

| Atual | Final | Status | Ação |
|-------|-------|--------|------|
| `/credentials/{userId}` | `/tenants/{tenantId}/credentials/{environment}` | ⚠️ HÍBRIDO | Mover dados |
| `/integration_logs/{logId}` | `/tenants/{tenantId}/integration_logs/{logId}` | ⚠️ HÍBRIDO | Mover dados |
| `/mapping_versions/{id}` | `/tenants/{tenantId}/mapping_versions/{id}` | ❓ VERIFICAR | Mover se existe |
| Sem rate limiting tenant | `/tenants/{tenantId}/rate_limits/{userId}/{op}` | ❌ NOVO | Implementar |
| Sem API keys | `/tenants/{tenantId}/api_keys/{keyId}` | ❌ NOVO | Implementar |
| Sem webhooks | `/tenants/{tenantId}/webhooks/{webhookId}` | ❌ NOVO | Implementar |

### Storage Migrations

| Atual | Final | Status | Ação |
|-------|-------|--------|------|
| `/nfe-55/{fileName}.xml` | `/{tenantId}/nfe-55/xml-enviados/{fileName}_{ts}.xml` | ⚠️ HÍBRIDO | Reorganizar |
| `/nfe-57/{fileName}.xml` | `/{tenantId}/nfe-57/xml-enviados/{fileName}_{ts}.xml` | ⚠️ HÍBRIDO | Reorganizar |
| Sem json salvo | `/{tenantId}/nfe-55/json-enviados/{fileName}_{ts}.json` | ✅ JÁ FEITO | OK |
| Sem response | `/{tenantId}/nfe-55/responses/{fileName}_{ts}.response.json` | ✅ JÁ FEITO | OK |

---

## 4. Checklist de Mudanças Necessárias

### 4.1 Firestore Schema
- [ ] Migrar `/credentials/{userId}` → `/tenants/{tenantId}/credentials/{environment}`
- [ ] Migrar `/integration_logs/{logId}` → `/tenants/{tenantId}/integration_logs/{logId}`
- [ ] Implementar `/tenants/{tenantId}/metadata/{tenantId}`
- [ ] Implementar `/tenants/{tenantId}/rate_limits/`
- [ ] Implementar `/tenants/{tenantId}/api_keys/`
- [ ] Implementar `/tenants/{tenantId}/webhooks/`
- [ ] Criar coleção global `/_admin/users/`
- [ ] Criar coleção global `/_admin/tenants/`
- [ ] Criar coleção global `/_admin/system_config/`

### 4.2 Storage Schema
- [ ] Preparar migração `/nfe-55/{file}` → `/{tenantId}/nfe-55/xml-enviados/{file}_{ts}`
- [ ] Preparar migração `/nfe-57/{file}` → `/{tenantId}/nfe-57/xml-enviados/{file}_{ts}`
- [ ] Implementar quarantine para XMLs inválidos
- [ ] Implementar backup automático para S3 ou GCS (futuro)

### 4.3 Código (Backend Functions)

**tenantAccess.ts**:
- [x] ✅ tenantCollection() - OK
- [x] ✅ tenantDoc() - OK
- [ ] Adicionar tenantMetadata()
- [ ] Adicionar tenantStorage() para normalizar Storage paths

**integrationLogManager.ts**:
- [x] ✅ Já usa tenantId corretamente - OK
- [ ] Adicionar método para buscar logs por date range

**credentialsHelper.ts**:
- [x] ✅ Já usa tenants/{tenantId}/credentials - OK
- [ ] Documentar deprecação de /credentials/{userId}

**auditLogger.ts**:
- [x] ✅ Já salva em /tenants/{tenantId}/audit_logs - OK
- [ ] Adicionar método para audit global /_admin/audit_logs

**stateManager.ts**:
- [x] ✅ Já usa tenantId corretamente - OK
- [ ] Adicionar método para buscar histórico de estado

**idempotencyManager.ts**:
- [x] ✅ Já usa /tenants/{tenantId}/idempotency_keys - OK

**taskQueueManager.ts**:
- [x] ✅ Já usa /tenants/{tenantId}/queued_tasks - OK

**rateLimiter.ts**:
- [ ] Refatorar para usar /tenants/{tenantId}/rate_limits
- [ ] Adicionar reset por tenant

**xmlValidator.ts**:
- [x] ✅ Stateless - OK

### 4.4 Firestore Rules (`firestore.rules`)
- [ ] Add: `match /tenants/{tenantId}` - scope to tenant
- [ ] Add: `match /_admin/{document=**}` - admin only
- [ ] Update: Storage rules para tenant prefix
- [ ] Document: Multi-tenant access patterns
- [ ] Deprecate: Old global collection rules

### 4.5 Código (Frontend/Hosting)
- [ ] Verificar se Frontend usa tenantId corretamente
- [ ] Atualizar Storage paths em componentes
- [ ] Atualizar Firestore queries

---

## 5. Implementation Plan

### Phase A: Preparação (Dia 1)
1. Criar backup completo do Firestore
2. Criar script de validação (verificar dados em ambas estruturas)
3. Criar script de rollback
4. Teste em staging/emulator

### Phase B: Migration (Dia 2)
1. Deploy funções com suporte DUAL (ler de ambos, escrever em novo)
2. Migrar dados históricos com script
3. Validar integridade de dados
4. Monitorar logs

### Phase C: Cutover (Dia 3)
1. Update Firestore rules para forçar novo padrão
2. Update Storage rules para novo padrão
3. Deprecate leitura de estrutura antiga
4. Monitorar erros

### Phase D: Cleanup (Dia 4+)
1. Remover suporte de estrutura antiga (após 7 dias)
2. Limpar dados antigos
3. Documentação final
4. Arquivamento

---

## 6. Scripts Necessários

### 6.1 Backup & Validation
```bash
# Backup antes de migração
firebase firestore:export ./backups/pre-migration-$(date +%s)

# Validar cobertura de dados
node scripts/validate-multi-tenant-coverage.js

# Comparar estruturas
node scripts/compare-old-new-structure.js
```

### 6.2 Data Migration
```bash
# migrar-dados.js
# - Lê /credentials/{userId}
# - Escreve /tenants/{tenantId}/credentials/{environment}
# - Move Storage files para novo path

# Fase dual-write (código):
# 1. Ler: tenta novo, fallback para antigo
# 2. Escrever: escreve em ambos
```

### 6.3 Validação Pós-Migração
```bash
# Verificar zero inconsistências
node scripts/post-migration-validation.js

# Verificar performance de queries
node scripts/benchmark-queries.js
```

---

## 7. Histórico de Decisões (Decision Log)

**D1: Tenant Scope**
- ✅ Decisão: TODOS os dados (exceto admin) scoped por tenantId
- Racional: Segurança, isolamento, conformidade

**D2: Rate Limiting**
- ✅ Decisão: Rate limits são per-tenant + per-user + per-operation
- Exemplo: `/tenants/{tenantId}/rate_limits/users/{userId}/operations/{operation}`

**D3: Audit Logs**
- ✅ Decisão: Dual audit (tenant-scoped + global admin)
- Tenant: Logs visíveis para tenant admin
- Admin: Logs in `/_admin/audit_logs` para compliance

**D4: Storage Paths**
- ✅ Decisão: {tenantId}/ como prefixo OBRIGATÓRIO em todos os caminhos
- Benefício: Isolamento, fácil backup per-tenant

**D5: Backward Compatibility**
- ✅ Decisão: Dual-read durante migração por 7 dias, depois deprecate

---

## 8. Estimativa de Esforço

| Task | Hours | Effort |
|------|-------|--------|
| Auditoria completa | 2 | 🟡 Médio |
| Definir padrão | 1 | 🟢 Baixo |
| Criar scripts | 4 | 🟡 Médio |
| Migração dados | 2 | 🟡 Médio |
| Atualizar código | 6 | 🔴 Alto |
| Testes | 4 | 🟡 Médio |
| Deploy staged | 3 | 🟡 Médio |
| Documentação | 2 | 🟢 Baixo |
| **TOTAL** | **24** | **2 dias** |

---

## 9. Dependências & Bloqueadores

- ✅ Todas as 4 Phases (P1) devem estar completas antes
- ✅ nenhum bloqueador técnico identificado
- ✅ Backward compatibility garantida durante fase DUAL

---

## 10. Success Criteria

- [ ] 100% dos dados migrados
- [ ] 0 inconsistências Firestore
- [ ] 0 inconsistências Storage
- [ ] Todas funções funcionando sem erro
- [ ] Performance não degradada
- [ ] Audit trail completo
- [ ] Documentação atualizada
- [ ] Testes automatizados passando

---

**Status**: 🔄 AUDITORIA EM ANDAMENTO  
**Próximo Passo**: Executar análise completa de dados + identificar inconsistências

