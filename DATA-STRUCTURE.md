# Estrutura de Dados - Firestore + Storage

## Firestore Collections

### 1. credentials/{uid}

**Objetivo**: Armazenar credenciais do usuário para integração Avalara

**Path**: `/credentials/{userId}`

**Schema**:
```typescript
{
  clientId: string;           // Client ID Avalara
  environment: 'sandbox' | 'production';
  lastTokenAt: Timestamp;     // Quando foi gerado último token
  updatedAt: Timestamp;       // Última atualização
}
```

**Exemplo**:
```json
{
  "clientId": "client_id_abc123",
  "environment": "sandbox",
  "lastTokenAt": {"_seconds": 1673620200, "_nanoseconds": 0},
  "updatedAt": {"_seconds": 1673620200, "_nanoseconds": 0}
}
```

**Regras Firestore**:
```
allow read, write: if request.auth.uid == resource.id;
```

**Índices**: Nenhum necessário (single document lookup)

---

### 2. integration_logs

**Objetivo**: Histórico de todas as integrações realizadas

**Path**: `/integration_logs/{logId}`

**Schema**:
```typescript
{
  id?: string;                // Gerado pelo firestore (_id)
  fileName: string;           // Nome do arquivo XML
  modelo: '55' | '57';        // Modelo do documento
  status: 'pending' | 'processing' | 'success' | 'failed';
  integrationId?: string;     // UUID retornado por Avalara
  error?: string;             // Mensagem de erro (se houver)
  createdAt: Timestamp;       // Data de criação
  updatedAt: Timestamp;       // Data de última atualização
}
```

**Exemplo**:
```json
{
  "fileName": "nfe-sp-123.xml",
  "modelo": "55",
  "status": "success",
  "integrationId": "550e8400-e29b-41d4-a716-446655440000",
  "error": null,
  "createdAt": {"_seconds": 1673620200, "_nanoseconds": 0},
  "updatedAt": {"_seconds": 1673620215, "_nanoseconds": 0}
}
```

**Regras Firestore**:
```
allow read, write: if request.auth != null;
allow delete: if request.auth.token.admin == true;
```

**Índices** (criar via Firebase Console):
```
Collection: integration_logs
- Field: status (Ascending) + createdAt (Descending)
- Field: modelo (Ascending) + createdAt (Descending)
- Field: createdAt (Descending)
```

**Queries Típicas**:
```
// Últimos 100 logs
db.collection('integration_logs')
  .orderBy('createdAt', 'desc')
  .limit(100)

// Logs do modelo 55 com falha
db.collection('integration_logs')
  .where('modelo', '==', '55')
  .where('status', '==', 'failed')
  .orderBy('createdAt', 'desc')

// Logs dos últimos 7 dias
const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
db.collection('integration_logs')
  .where('createdAt', '>=', sevenDaysAgo)
  .orderBy('createdAt', 'desc')
```

---

### 3. mapping_versions

**Objetivo**: Armazenar versões de mapeamentos XML → JSON

**Path**: `/mapping_versions/{id}`

**Schema**:
```typescript
{
  version: string;                    // Ex: "1.0.0" (semântico)
  modelo: '55' | '57';                // Qual modelo
  schema: Record<string, any>;        // Estrutura do mapeamento
  createdAt: Timestamp;
  updatedAt: Timestamp;
  active: boolean;                    // Qual versão usar atualmente
  changelog?: string;                 // O que mudou
}
```

**Exemplo**:
```json
{
  "version": "1.0.0",
  "modelo": "55",
  "active": true,
  "schema": {
    "ide": {
      "cUF": {"xpath": "/NFe/infNFe/ide/cUF", "type": "string"},
      "natOp": {"xpath": "/NFe/infNFe/ide/natOp", "type": "string"},
      "mod": {"xpath": "/NFe/infNFe/ide/mod", "type": "string"}
    },
    "emit": {
      "CNPJ": {"xpath": "/NFe/infNFe/emit/CNPJ", "type": "string"}
    }
  },
  "createdAt": {"_seconds": 1673620200, "_nanoseconds": 0},
  "updatedAt": {"_seconds": 1673620200, "_nanoseconds": 0},
  "changelog": "Initial version - basic fields"
}
```

**Regras Firestore**:
```
allow read: if true;
allow write: if request.auth.token.admin == true;
```

**Índices**: Nenhum necessário (lookup por version/modelo)

**Queries Típicas**:
```
// Obter versão ativa para modelo 55
db.collection('mapping_versions')
  .where('modelo', '==', '55')
  .where('active', '==', true)
  .limit(1)

// Histórico de versões
db.collection('mapping_versions')
  .where('modelo', '==', '55')
  .orderBy('createdAt', 'desc')
```

---

## Cloud Storage Structure

### Folders

```
gs://seu-projeto.appspot.com/
├── nfe-55/
│   ├── arquivo1.xml
│   ├── arquivo2.xml
│   └── ...
└── nfe-57/
    ├── cte-file1.xml
    ├── nfe57-file2.xml
    └── ...
```

### File Metadata

```
Name: arquivo1.xml
Path: nfe-55/arquivo1.xml
Size: 2.5 KB
Content-Type: application/xml
Updated: 2024-01-13T14:30:00Z
Metadata (Custom):
  - processed: true
  - integrationId: 550e8400-...
```

### Storage Rules

```
service firebase.storage {
  match /b/{bucket}/o {
    match /nfe-55/{fileName=**} {
      allow read, write: if request.auth != null;
    }
    match /nfe-57/{fileName=**} {
      allow read, write: if request.auth != null;
    }
    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

---

## Data Flow Diagrams

### Fluxo Manual (UI)

```
┌─────────────────────┐
│   UI (React)        │
│  Credenciais +      │
│  Modelo + Execute   │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────────────────────┐
│  Cloud Function: processXMLManual   │
│  ├─ Read from Storage               │
│  ├─ Validate XML                    │
│  ├─ Create log (pending)            │ ──→ Firestore: integration_logs
│  ├─ Convert XML → JSON              │     (status: pending)
│  ├─ Auth Avalara                    │
│  ├─ POST to Avalara                 │
│  ├─ Poll status (30x, 2s)           │
│  └─ Update log (success/failed)     │ ──→ Firestore: integration_logs
└─────────────────────────────────────┘     (status: success/failed)
           │
           ↓
        Avalara API
     (OAuth + Fiscal)
```

### Fluxo Automático (Scheduler)

```
┌────────────────────┐
│  Cloud Scheduler   │
│  (every 60 min)    │
└──────────┬─────────┘
           │
           ↓
┌──────────────────────────────────────┐
│ Cloud Function: processXMLAutomatic  │
│ ├─ List XMLs from Storage            │
│ ├─ For each unprocessed:             │
│ │  └─ [processXMLManual] flow        │ ──→ Firestore: integration_logs
│ └─ Done                              │
└──────────────────────────────────────┘
```

---

## Ciclo de Vida de um Documento

```
1. XML Uploaded
   └─ Storage: nfe-55/arquivo.xml

2. Manual Trigger (UI)
   └─ Call processXMLManual({modelo, filePath})

3. Create Log (pending)
   └─ Firestore: integration_logs/{id}
      - status: "pending"
      - createdAt: now

4. Processing
   └─ Firestore: integration_logs/{id}
      - status: "processing"
      - updatedAt: now

5a. Success
    └─ Firestore: integration_logs/{id}
       - status: "success"
       - integrationId: "uuid"
       - updatedAt: now

5b. Failure
    └─ Firestore: integration_logs/{id}
       - status: "failed"
       - error: "mensagem de erro"
       - updatedAt: now

6. Reprocess (Optional)
   └─ Call reprocessIntegration({logId})
   └─ Retorna ao passo 3
```

---

## Consultas Úteis (Firestore)

### Dashboard Stats

```typescript
// Total de integrações
const total = await db.collection('integration_logs').count().get();

// Sucesso rate hoje
const today = new Date().setHours(0, 0, 0, 0);
const todayStart = new Timestamp(Math.floor(today / 1000), 0);

const successToday = await db.collection('integration_logs')
  .where('createdAt', '>=', todayStart)
  .where('status', '==', 'success')
  .count().get();

const failureToday = await db.collection('integration_logs')
  .where('createdAt', '>=', todayStart)
  .where('status', '==', 'failed')
  .count().get();

// Taxa de sucesso
const rate = (successToday / (successToday + failureToday)) * 100;
```

### Monitoramento

```typescript
// Falhas nos últimos 24h
const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
const failures = await db.collection('integration_logs')
  .where('createdAt', '>=', new Timestamp(Math.floor(yesterday.getTime() / 1000), 0))
  .where('status', '==', 'failed')
  .get();

// Se mais de 5 falhas, enviar alerta
if (failures.size > 5) {
  await sendAlertEmail(admin, failures.docs);
}
```

---

## Backup & Recovery

### Exportar Dados

```bash
gcloud firestore export gs://seu-bucket/backup-2024-01-13
```

### Restaurar

```bash
gcloud firestore import gs://seu-bucket/backup-2024-01-13
```

### Limpar Collection (Cuidado!)

```typescript
const batch = db.batch();
const snapshot = await db.collection('integration_logs').get();
snapshot.docs.forEach(doc => {
  batch.delete(doc.ref);
});
await batch.commit();
```
