# Documentação Técnica - Integrador Fiscal NFe/CTe

## Visão Geral

Sistema de integração automático e manual de documentos fiscais (NF-e, CTe) com a plataforma Avalara Tax Compliance via Firebase + React.

## Arquitetura

### Camadas

```
┌─────────────────────────────────────────────┐
│           React UI (Vite)                   │
│  - Credenciais, Logs, Execução Manual       │
└──────────────┬──────────────────────────────┘
               │ Axios (HTTP)
               ↓
┌─────────────────────────────────────────────┐
│     Firebase Cloud Functions (Node.js)      │
│  ├─ avalaraAuth: OAuth Avalara              │
│  ├─ processXMLManual: Ingestão manual       │
│  ├─ processXMLAutomatic: Scheduler 1h       │
│  ├─ reprocessIntegration: Retry              │
│  └─ getLogs: Histórico                      │
└──────────────┬──────────────────────────────┘
               │
    ┌──────────┼──────────┐
    ↓          ↓          ↓
 Storage   Firestore   Avalara APIs
 (XML)     (Logs)      (OAuth/Fiscal)
```

## Componentes Principais

### Frontend (React)

#### App.tsx
- Estado global de credenciais, processing, logs
- Orquestra comunicação entre componentes
- Inicializa busca de logs ao montar

#### CredentialsForm.tsx
- Formulário para Client ID, Client Secret
- Toggle de visibilidade de senha
- Seleção de ambiente (sandbox/production)
- Indicador de ambiente ativo

#### ExecutionPanel.tsx
- Seleção de modelo (55/57)
- Botão de execução manual
- Aviso de confirmação se ambiente diverge
- Indicador visual do ambiente (sandbox/production)

#### LogsPanel.tsx
- Tabela de integrações históricas
- Status visual (✅ sucesso, ❌ falha, ⏳ processando)
- Botões de ação (ver erro, reprocessar)
- Estado vazio quando sem logs

### Backend (Firebase Functions)

#### avalaraTokenManager.ts
```typescript
class AvalaraTokenManager {
  - getAccessToken(): Promise<string>
    → Retorna token válido (cache + refresh automático)
  - setCredentials(creds): void
    → Atualiza credenciais e invalida cache
}
```

**Flow:**
1. Verificar se token ainda válido (com 5 min de margem)
2. Se expirado, chamar endpoint de auth
3. Armazenar em memória com timestamp de expiração
4. Injetar em headers das chamadas API

#### xmlToJsonConverter.ts
```typescript
class XMLToJsonConverter {
  - convertNFe55(xml): Promise<Record>
  - convertCTe57(xml): Promise<Record>
  - validateXML(xml): Promise<{valid, errors}>
  - applyMapping(parsed, mapping): Record
}
```

**Flow:**
1. Parsear XML com xml2js
2. Validar estrutura (NFe ou CTe)
3. Extrair campos conforme mapping
4. Retornar JSON estruturado para Avalara

#### avalaraFiscalService.ts
```typescript
class AvalaraFiscalService {
  - sendFiscalDocument(doc): Promise<IntegrationResponse>
  - getIntegrationStatus(integrationId): Promise<IntegrationResponse>
  - pollIntegrationStatus(integrationId, maxAttempts, delayMs)
}
```

**Flow:**
1. Obter access token
2. POST documento para `/taxcompliance/v2/fiscal/dfe`
3. Retorna `integrationId`
4. Fazer polling de `/v2/integration/{id}` (até 30 tentativas, 2s delay)
5. Retornar status final

#### integrationLogManager.ts
```typescript
class IntegrationLogManager {
  - createLog(fileName, modelo, status): Promise<string>
  - updateLog(logId, updates): Promise<void>
  - getLogs(filters?): Promise<IntegrationLog[]>
}
```

**Flow:**
1. Criar doc em `integration_logs` ao iniciar
2. Atualizar status (processing → success/failed)
3. Incluir integrationId e erro (se houver)
4. Retornar últimos 100 logs ordenados por data DESC

#### storageService.ts
```typescript
class StorageService {
  - uploadXML(modelo, fileName, content): Promise<string>
  - getXML(filePath): Promise<string>
  - listXMLs(modelo): Promise<string[]>
  - deleteXML(filePath): Promise<void>
}
```

**Flow:**
1. Listar arquivos em `nfe-55/` ou `nfe-57/`
2. Download de XML específico
3. Suportar upload para testes

### Cloud Functions Exposed

#### healthCheck (HTTP GET)
- Verificar saúde do backend
- Resposta: `{status: 'ok', timestamp, version}`

#### avalaraAuth (Callable)
**Input:** `{clientId, clientSecret, environment}`
**Output:** `{success, message, environment}`

- Validar credenciais contra Avalara
- Salvar em Firestore (Coleção `credentials/{uid}`)
- Retornar sucesso/erro

#### processXMLManual (Callable)
**Input:** `{modelo: '55'|'57', filePath: string}`
**Output:** `{success, integrationId, status}`

1. Autenticar user
2. Buscar XML do Storage
3. Validar estrutura
4. Converter XML → JSON
5. Enviar ao Avalara
6. Fazer polling (até 30x, 2s delay)
7. Atualizar log com resultado
8. Retornar status final

#### reprocessIntegration (Callable)
**Input:** `{logId: string}`
**Output:** `{success, status}`

- Buscar log original
- Obter arquivo original
- Reprocessar igual a `processXMLManual`

#### getLogs (Callable)
**Input:** `{modelo?, status?}`
**Output:** `{success, logs: IntegrationLog[]}`

- Query Firestore com filtros opcionais
- Retornar últimos 100 logs DESC

#### processXMLAutomatic (Pub/Sub Scheduled)
**Trigger:** A cada 60 minutos
**Flow:**
1. Listar XMLs em `nfe-55/` e `nfe-57/`
2. Para cada arquivo não processado:
   - Criar log
   - Executar mesmo flow de `processXMLManual`
   - Atualizar log com resultado

## Fluxo de Dados

### Manual via UI

```
[UI] Credenciais + "Executar"
  ↓
[avalaraAuth] Validar no Avalara
  ↓ (sucesso)
[UI] Seleciona modelo + "Executar Agora"
  ↓ (com check de divergência de ambiente)
[processXMLManual]
  ├─ Buscar XML do Storage
  ├─ Validar estrutura
  ├─ Converter XML → JSON (mapeamento v1.0.0)
  ├─ Autenticar Avalara (getAccessToken)
  ├─ POST /taxcompliance/v2/fiscal/dfe
  ├─ Polling /v2/integration/{id} (30x, 2s)
  └─ Atualizar log com resultado
  ↓
[UI] Exibe log atualizado em tempo real
```

### Automático (Scheduler)

```
[Pub/Sub] Trigger a cada 1h
  ↓
[processXMLAutomatic]
  ├─ Listar XMLs (nfe-55/, nfe-57/)
  ├─ Para cada não processado:
  │  └─ [processXMLManual] (mesmo flow)
  └─ Log com resultado
```

## Tratamento de Erros

### Validação XML
- XML vazio → erro imediato
- Raiz não é NFe/CTe → erro imediato
- Parse failure → erro com mensagem

### Autenticação Avalara
- 401/403 → credenciais inválidas
- 500/503 → tentar refresh ou retry
- Timeout → retry com backoff exponencial

### Integração Fiscal
- 4xx → erro no documento (gravar como falha)
- 5xx → retry com backoff
- Timeout no polling → após 30 tentativas marcar como timeout

### Reprocessamento
- Só permite se status anterior é "failed"
- Mantém histórico de tentativas (createdAt, updatedAt)

## Segurança

### Firestore Rules
```
credentials/{uid} → read/write apenas user
integration_logs → read/write user, admin pode deletar
mapping_versions → read public, write admin
```

### Storage Rules
```
nfe-55/, nfe-57/ → read/write apenas user
```

### Environment
- Client Secret armazenado apenas em tempo de request
- Não persiste em Firestore (apenas client_id + environment)
- Token Avalara em memória (TTL 24h)

## Versionamento de Mapeamentos

### Schema

```typescript
interface MappingVersion {
  version: '1.0.0' // Semântico
  modelo: '55'|'57'
  fields: {
    [seção]: {
      [campo]: {xpath, type, required?, format?}
    }
  }
  createdAt: Date
  active: boolean
}
```

### Armazenamento
- Firestore: `mapping_versions/{id}`
- Code: `shared/mappings/` e `functions/src/mappings.ts`

### Evolução
1.0.0 → 1.1.0: Adicionar novos campos
1.0.0 → 2.0.0: Quebrar compatibilidade (remover campos)

## Performance

### Caching
- Token Avalara: 24h com 5 min de margem
- XML: não cachear (sempre ler do Storage)
- Mapeamentos: inline em memory

### Parallelização
- Processar múltiplos XMLs em paralelo (max 5 concurrent)
- Usar Promise.all() em scheduler

### Timeouts
- Polling: 60s máximo (30x @ 2s)
- Auth: 10s
- Fiscal: 30s

## Monitoramento

### Logs (Firestore)
- `integration_logs`: armazenar tudo
- Índices: status + createdAt, modelo + createdAt

### Métricas (Próximas)
- Total de integrações por dia/mês
- Taxa de sucesso/falha
- Tempo médio de polling
- Erros mais frequentes

### Alertas (Pausado)
- Email ao admin se 5+ falhas em 1h
- Webhook para Slack/Teams

## Testing

### Unit Tests (TODO)
```bash
npm run test
```

- AvalaraTokenManager: mock auth endpoint
- XMLToJsonConverter: fixtures de XML real
- AvalaraFiscalService: mock API responses
- IntegrationLogManager: mock Firestore

### E2E Tests (TODO)
```bash
npm run test:e2e
```

- Upload XML via UI
- Executar integração manual
- Verificar log criado e atualizado
- Reprocessar se falhar

## Troubleshooting

| Erro | Causa | Solução |
|------|-------|---------|
| 401 Unauthorized | Client ID/Secret inválidos | Verificar credenciais no dashboard Avalara |
| XML parse error | XML malformado | Validar XML offline |
| Polling timeout | API Avalara lenta | Aumentar maxAttempts ou delayMs |
| Storage 403 | Sem permissão | Verificar Firestore rules e auth |
| Token expirado | Mais de 24h | Refresh automático, rarely issue |

## Deploy Checklist

- [ ] `.env` preenchido com valores reais
- [ ] `firebase.json` com project_id correto
- [ ] Firestore rules aplicadas
- [ ] Storage rules aplicadas
- [ ] Cloud Scheduler habilitado (se usar automático)
- [ ] CORS configurado se frontend em domínio diferente
- [ ] Email alerts implementado (futuro)
- [ ] Testes passando
