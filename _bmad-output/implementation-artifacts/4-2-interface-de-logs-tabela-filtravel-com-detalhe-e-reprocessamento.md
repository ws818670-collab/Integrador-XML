---
baseline_commit: "3143580"
---

# História 4.2: Interface de Logs — Tabela Filtrável com Detalhe e Reprocessamento

**Épico:** 4 — Monitoramento em Tempo Real e Auditoria
**Status:** review

## Story

Como operador ou admin,
Quero visualizar todas as integrações com filtros e ver o histórico completo de cada documento,
Para que eu identifique falhas rapidamente e possa reprocessar sem sair da tela.

## Acceptance Criteria

1. Tabela em `/logs` alimentada por `integrationLogs` do contexto (via `useIntegrationLogs` — Story 4.1)
2. Status badge de cada linha atualiza sem reload quando `onSnapshot` entrega mudança
3. Linha recebe highlight sutil (200ms) ao ter status alterado em tempo real
4. Filtros disponíveis: status, data/período, modelo (NF-e 55 / CT-e 57), ambiente (sandbox/production)
5. Status filter inclui todos os valores reais: all, PENDING, PROCESSING, SENT, confirmed, rejected, FAILED
6. Clique em linha abre detalhe com: timeline de transições, `mappingRuleVersion`, `errorMessage` limpa, chaves 44 dígitos em `font-mono`
7. Integração com status FAILED ou rejected exibe botão "Reprocessar" — chama callable `reprocessXML`
8. Após reprocessar, badge da linha atualiza para PENDING via `onSnapshot` sem ação do usuário
9. 5 skeleton rows enquanto `isLogsLoading === true` — sem spinner central
10. Estado vazio: "Nenhuma integração encontrada" com botão "Fazer primeiro upload" (navega para `/upload`)
11. Badge de status com `aria-label="Status: {valor}"`

## Tasks / Subtasks

- [x] Task 1: Estender interface `IntegrationLog` com campos novos
  - [x] Adicionar `mappingRuleVersion?: string` e `errorMessage?: string` à interface em `xmlService.ts`

- [x] Task 2: Atualizar filtros em `LogsPage.tsx`
  - [x] Adicionar filtro de modelo (`selectedModelo: 'all' | '55' | '57'`)
  - [x] Adicionar filtro de ambiente (`envFilter: 'all' | 'sandbox' | 'production'`)
  - [x] Atualizar opções do filtro de status: `all | PENDING | PROCESSING | SENT | confirmed | rejected | FAILED`
  - [x] Atualizar `applyFilters` para aplicar os novos filtros

- [x] Task 3: Skeleton e estado vazio em `LogsList.tsx`
  - [x] Aceitar prop `isLoading?: boolean` (ou ler de `useLogs()`)
  - [x] Quando `isLoading`, renderizar 5 linhas skeleton (div shimmer, sem spinner)
  - [x] Quando lista vazia e não loading, renderizar "Nenhuma integração encontrada" + botão "Fazer primeiro upload"
  - [x] Botão navega para `/upload` via `useNavigate`

- [x] Task 4: Status badge com aria-label e highlight em `LogsList.tsx`
  - [x] Substituir ícones de texto (✅ 🔄 etc) por badges coloridos com label e `aria-label="Status: {valor}"`
  - [x] Adicionar CSS keyframe `@keyframes row-highlight` (flash 200ms de cor suave)
  - [x] `useRef<Map<string, string>>` para rastrear statuses anteriores por log ID
  - [x] `useEffect` em `logs`: ao detectar mudança de status em um ID, adicionar classe `row-highlight` à linha; remover após 200ms

- [x] Task 5: Atualizar `LogDetail.tsx` com timeline, reprocessamento e formatação
  - [x] Aba "Info": mostrar `errorMessage` (fallback para `error`) em destaque se presente
  - [x] Aba "Info": mostrar `mappingRuleVersion` se presente
  - [x] Timeline de transições: linha do tempo horizontal/vertical com badges de status e timestamps disponíveis (`createdAt` = PENDING, `updatedAt` = status atual, `processedAt` = SENT se existir)
  - [x] `chaveAcesso` e hashes SHA-256 em `fontFamily: 'monospace'` (`font-mono`)
  - [x] Botão "Reprocessar" visível quando `status` é `FAILED`, `failed`, ou `rejected`
  - [x] Botão chama `reprocessXML({ tenantId, logId: log.id })` via `httpsCallable`
  - [x] Durante chamada: botão desabilitado com texto "Reprocessando..."
  - [x] Toast de sucesso/erro após retorno da callable

- [x] Task 6: Build e verificação
  - [x] `npx tsc --noEmit` na pasta `hosting/` — zero erros

## Dev Notes

### Estado Atual dos Componentes

**LogsPage.tsx** (528 linhas):
- Usa `useLogs()` → `integrationLogs`, `refreshLogs`, `selectLog`
- Filtros existentes: `executionDay`, `periodStart`, `periodEnd`, `noteNumber`, `noteKey`, `statusFilter`
- `statusFilter` atual: `'all' | 'success' | 'failed' | 'pending' | 'processing'` — incompleto
- Layout master-detail: lista (520px) + detalhe (flex-1)

**LogsList.tsx**:
- Props: `logs?`, `selectedIds?`, `onSelectionChange?`, `isLoading?`
- Status exibido via ícones: ✅ 🔄 ❌ ⏳ — sem badges, sem aria-label
- Grid: `[checkbox 30px] [Status 118px] [Modelo 78px] [Documento flex] [Data/Hora 112px]`

**LogDetail.tsx**:
- Abas: Info / JSON / Logs / Arquivos
- Aba Info: mostra `log.error` se houver
- Sem `mappingRuleVersion`, sem timeline visual, sem botão Reprocessar
- Sem font-mono em chaves

### IntegrationLog — Interface Atual vs Necessária

Interface atual em `xmlService.ts`:
```typescript
status: 'pending' | 'processing' | 'success' | 'failed'  // incompleto
error?: string;          // campo existente
// faltam:
mappingRuleVersion?: string;
errorMessage?: string;   // nome semântico melhor que 'error'
```

Adicionar em `xmlService.ts`:
```typescript
export interface IntegrationLog {
  // ... campos existentes ...
  mappingRuleVersion?: string;
  errorMessage?: string;  // mensagem limpa do Firestore (campo errorMessage do backend)
}
```

Manter `error?: string` para compatibilidade — `LogDetail` usa `log.error`.

### Status Values Reais no Firestore

O Firestore armazena: `PENDING | PROCESSING | SENT | confirmed | rejected | FAILED | RETRYING`
A interface atual declara: `'pending' | 'processing' | 'success' | 'failed'`

O filtro de status deve aceitar como string (sem restringir ao tipo da interface):

```typescript
const STATUS_OPTIONS = [
  { value: 'all',        label: 'Todos' },
  { value: 'PENDING',    label: 'Aguardando' },
  { value: 'PROCESSING', label: 'Processando' },
  { value: 'SENT',       label: 'Enviado' },
  { value: 'confirmed',  label: 'Confirmado' },
  { value: 'rejected',   label: 'Rejeitado' },
  { value: 'FAILED',     label: 'Falhou' },
];
```

No `applyFilters`, comparar com `log.status`:
```typescript
if (statusFilter !== 'all' && log.status !== statusFilter) return false;
```

### Highlight em Tempo Real — Padrão

```typescript
// Em LogsList.tsx
const prevStatusRef = useRef<Map<string, string>>(new Map());
const [changedIds, setChangedIds] = useState<Set<string>>(new Set());

useEffect(() => {
  const changed = new Set<string>();
  logs?.forEach(log => {
    const prev = prevStatusRef.current.get(log.id);
    if (prev !== undefined && prev !== log.status) {
      changed.add(log.id);
    }
    prevStatusRef.current.set(log.id, log.status);
  });
  if (changed.size > 0) {
    setChangedIds(changed);
    const timer = setTimeout(() => setChangedIds(new Set()), 200);
    return () => clearTimeout(timer);
  }
}, [logs]);

// Na linha da tabela:
className={changedIds.has(log.id) ? 'log-row-highlight' : ''}
```

CSS (inline ou em arquivo de styles):
```css
@keyframes row-highlight {
  0% { background-color: #fef9c3; }
  100% { background-color: transparent; }
}
.log-row-highlight {
  animation: row-highlight 200ms ease-out;
}
```

### Status Badge Colorido — Padrão do Projeto

O `DashboardPage.tsx` (Story 3.6) já definiu `STATUS_CONFIG` com cores e labels. Usar o mesmo mapeamento no LogsList:

| Status      | Label       | Bg        | Border    | Cor do texto |
|-------------|-------------|-----------|-----------|--------------|
| PENDING     | Aguardando  | #fef3c7   | #fcd34d   | #92400e      |
| PROCESSING  | Processando | #dbeafe   | #93c5fd   | #1e40af      |
| SENT        | Enviado     | #ede9fe   | #c4b5fd   | #5b21b6      |
| confirmed   | Confirmado  | #dcfce7   | #86efac   | #166534      |
| success     | Confirmado  | #dcfce7   | #86efac   | #166534      |
| rejected    | Rejeitado   | #ffedd5   | #fdba74   | #9a3412      |
| FAILED      | Falhou      | #fee2e2   | #fca5a5   | #991b1b      |
| failed      | Falhou      | #fee2e2   | #fca5a5   | #991b1b      |

Badge HTML:
```tsx
<span
  style={{ ... }}
  aria-label={`Status: ${log.status}`}
>
  {cfg.label}
</span>
```

### Reprocessamento — Callable Existente

A callable `reprocessXML` (Story 3.4) está implementada e exportada em `functions/src/index.ts`.

Invocar do frontend:
```typescript
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase-config';

const reprocessXMLFn = httpsCallable(functions, 'reprocessXML');
await reprocessXMLFn({ tenantId, logId: log.id });
```

Não é necessário criar nova função — apenas chamar a callable existente.

### Timeline de Transições — Campos Disponíveis

Campos de timestamp disponíveis no documento:
- `createdAt` → estado PENDING (upload)
- `processedAt` → estado SENT (quando `processXMLDirect` foi chamado, se presente)
- `updatedAt` → última atualização (estado atual)

Timeline visual simples (horizontal):
```
PENDING (createdAt) → PROCESSING → SENT (processedAt) → confirmed/rejected (updatedAt)
```

Não é necessário buscar subcoleção de auditLogs para esta story — timestamps do documento são suficientes.

### reprocessXML no xmlService.ts

Criar função `reprocessLog` em `xmlService.ts` (ou chamar httpsCallable diretamente no LogDetail):

```typescript
export async function reprocessLog(tenantId: string, logId: string): Promise<void> {
  await ensureSignedIn();
  const fn = httpsCallable(functions, 'reprocessXML');
  await fn({ tenantId, logId });
}
```

### isLogsLoading no LogsList

`isLogsLoading` está disponível via `useLogs()` (adicionado em Story 4.1):
```typescript
const { integrationLogs, isLogsLoading } = useLogs();
```

LogsList pode receber `isLoading` como prop OU chamar `useLogs()` internamente. Preferir prop para manter o componente testável.

## Dev Agent Record

### Completion Notes

- Todos os campos novos adicionados a `IntegrationLog`: `mappingRuleVersion`, `errorMessage`, `processedAt`, `retryCount`; status union estendido com todos os valores reais do Firestore
- `reprocessLog()` exportada em `xmlService.ts` invocando callable `reprocessXML`
- `LogsPage.tsx` atualizado com filtros de modelo e ambiente; status options completo
- `LogsList.tsx` reescrito: skeleton 5 linhas, empty state + botão navigate, badges coloridos com `aria-label`, highlight 200ms via `prevStatusRef`
- `LogDetail.tsx` atualizado: timeline horizontal com `createdAt`/`processedAt`/`updatedAt`, `errorMessage` fallback `error` com estilo vermelho, metadados (`mappingRuleVersion`, `retryCount`, `environment`, `integrationId`), `chaveAcesso` em monospace, botão Reprocessar + toast
- `npx tsc --noEmit` zero erros

## File List

- `hosting/src/services/xmlService.ts` — campos mappingRuleVersion e errorMessage adicionados + reprocessLog()
- `hosting/src/pages/LogsPage.tsx` — filtros de modelo e ambiente adicionados
- `hosting/src/components/LogsList.tsx` — skeleton, empty state, badges coloridos, aria-label, highlight
- `hosting/src/components/LogDetail.tsx` — timeline, mappingRuleVersion, errorMessage, font-mono, botão Reprocessar

## Change Log

- 2026-06-11: Story criada com contexto completo de código existente
