# UX Spec: Dashboard de Consumo v2

**Autor:** Sally (UX Designer)
**Data:** 2026-06-15
**Status:** Pronto para implementação

---

## 1. Contexto e Problema

O Dashboard atual tem dois problemas críticos:

1. **Fonte de dados frágil:** Todos os KPIs e a tabela de estatísticas são calculados lendo `integration_logs`. Como os logs expiram em 90 dias, o Dashboard perde dados históricos junto com eles.
2. **Propósito misturado:** A tela combina monitoramento de fila em tempo real ("Integrações Recentes", cards de status PENDING/PROCESSING) com análise de consumo histórico — são duas telas em uma.

### Solução
Separar as responsabilidades e criar uma fonte de dados persistente:
- O Dashboard vira uma tela exclusiva de **análise de consumo**, lendo de uma coleção de agregados mensais que não expira.
- O monitoramento de fila (Tenant Ativo + Integrações Recentes) pode ser acessado pela página de Logs quando necessário.

---

## 2. Arquitetura de Dados

### 2.1 Nova coleção: `consumption_stats`

**Path no Firestore:** `/tenants/{tenantId}/consumption_stats/{YYYY-MM}`

O documento `{YYYY-MM}` representa um mês completo (ex: `2026-06`).

```typescript
interface ConsumptionStatDoc {
  tenantId: string;
  year: number;          // ex: 2026
  month: number;         // 1–12
  total: number;         // XMLs que iniciaram processamento no mês
  confirmed: number;     // XMLs que chegaram ao estado CONFIRMED
  failed: number;        // XMLs que chegaram ao estado FAILED
  modelo55: number;      // Confirmados NF-e modelo 55
  modelo57: number;      // Confirmados CT-e modelo 57
  updatedAt: Timestamp;
}
```

**Campos derivados (calculados no frontend, não gravados):**
- `pending = total - confirmed - failed`
- `successRate = confirmed / total`
- `errorRate = failed / total`

### 2.2 Onde incrementar no backend

**Arquivo:** `functions/src/services/stateManager.ts`
**Método:** `StateManager.transitionState()`

Após confirmar que a transição foi gravada com sucesso, adicionar incremento assíncrono (fire-and-forget, sem bloquear o fluxo principal):

| Transição | Campo incrementado |
|-----------|-------------------|
| `PENDING → PROCESSING` (primeira entrada) | `total += 1` |
| `* → CONFIRMED` | `confirmed += 1` + `modelo55 += 1` ou `modelo57 += 1` |
| `* → FAILED` | `failed += 1` |

> **Nota:** O incremento de `total` deve ocorrer em `createIntegrationState()` (quando o PENDING é criado), não em `transitionState()`, para garantir que todo XML recebido seja contado, mesmo os que falharem antes de iniciar processamento.

**Função auxiliar a criar em `stateManager.ts`:**
```typescript
function getMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

async function incrementConsumptionStat(
  tenantId: string,
  fields: Partial<Record<'total' | 'confirmed' | 'failed' | 'modelo55' | 'modelo57', number>>,
  modelo?: '55' | '57'
): Promise<void> {
  try {
    const monthKey = getMonthKey();
    const now = new Date();
    const statRef = tenantDoc(tenantId, 'consumption_stats', monthKey);
    const increment = admin.firestore.FieldValue.increment(1);
    const updates: Record<string, unknown> = { updatedAt: admin.firestore.Timestamp.now() };
    for (const field of Object.keys(fields)) {
      updates[field] = increment;
    }
    await statRef.set(
      {
        tenantId,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        ...updates,
      },
      { merge: true }
    );
  } catch (error) {
    // fire-and-forget: não interromper o fluxo principal
    console.error('[ConsumptionStats] Erro ao incrementar stat:', error);
  }
}
```

### 2.3 Novo callable: `getConsumptionStats`

**Arquivo:** `functions/src/callables/getConsumptionStats.ts`

**Input:**
```typescript
interface GetConsumptionStatsInput {
  months: string[];  // ex: ['2026-04', '2026-05', '2026-06']
}
```

**Output:**
```typescript
interface ConsumptionStatItem {
  tenantId: string;
  clientName: string;
  totals: {
    total: number;
    confirmed: number;
    failed: number;
    pending: number;
    modelo55: number;
    modelo57: number;
  };
}

interface GetConsumptionStatsOutput {
  stats: ConsumptionStatItem[];
  monthsQueried: string[];
}
```

**Lógica do callable:**
1. Verificar `request.auth` — lançar `unauthenticated` se ausente.
2. Verificar se é admin (`auth.token.role === 'admin'`):
   - **Admin:** Buscar todos os tenants (coleção `/tenants`), depois para cada tenant ler `consumption_stats/{month}` para todos os meses solicitados.
   - **Não-admin:** Ler apenas tenants de `allowedClientIds` ou `clientIds` do documento `/users/{uid}`.
3. Para cada tenant, somar os valores de todos os meses em `totals`.
4. Calcular `pending = total - confirmed - failed`.
5. Retornar lista ordenada por `totals.total` descendente.

> **Atenção:** Usar `Promise.allSettled` ao buscar múltiplos tenants para evitar que um erro em um tenant derrube toda a resposta.

### 2.4 Novo serviço frontend

**Arquivo:** `hosting/src/services/consumptionService.ts`

```typescript
import { getFunctions, httpsCallable } from 'firebase/functions';

export interface ConsumptionStatItem {
  tenantId: string;
  clientName: string;
  totals: {
    total: number;
    confirmed: number;
    failed: number;
    pending: number;
    modelo55: number;
    modelo57: number;
  };
}

export async function fetchConsumptionStats(months: string[]): Promise<ConsumptionStatItem[]> {
  const functions = getFunctions();
  const fn = httpsCallable<{ months: string[] }, { stats: ConsumptionStatItem[] }>(
    functions,
    'getConsumptionStats'
  );
  const result = await fn({ months });
  return result.data.stats;
}

export function buildMonthKeys(periodOption: '1m' | '3m' | '6m' | '12m'): string[] {
  const monthCount = { '1m': 1, '3m': 3, '6m': 6, '12m': 12 }[periodOption];
  const keys: string[] = [];
  const now = new Date();
  for (let i = 0; i < monthCount; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    keys.push(`${year}-${month}`);
  }
  return keys;
}
```

---

## 3. Especificação da Tela

### 3.1 Cabeçalho / Hero

```
┌──────────────────────────────────────────────────────────────┐
│ Consumo de XMLs                                               │
│ Uso acumulado por cliente no período selecionado.             │
│ Ambiente: PRODUÇÃO  •  Atualizado em 10:10:06                │
└──────────────────────────────────────────────────────────────┘
```

- Título: **"Consumo de XMLs"**
- Subtítulo: mensagem contextual com ambiente e horário da última atualização
- Manter o mesmo estilo visual do `.dashboard-hero` atual

### 3.2 Toolbar

```
┌──────────────────────────────────────────────────────────────┐
│ Período:  [Últimos 3 meses ▾]          [Atualizar]           │
└──────────────────────────────────────────────────────────────┘
```

**Seletor de período** (`<select>`):
| Valor | Label exibido | Meses gerados |
|-------|--------------|---------------|
| `1m`  | Último mês   | mês atual |
| `3m`  | Últimos 3 meses *(padrão)* | mês atual + 2 anteriores |
| `6m`  | Últimos 6 meses | mês atual + 5 anteriores |
| `12m` | Último ano   | mês atual + 11 anteriores |

**Botão Atualizar:** força novo `fetchConsumptionStats`. Desabilitado enquanto `loading`.

### 3.3 Cards KPI

Quatro cards em linha (grid auto-fill, mínimo 140px cada).

```
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ PROCESSADOS     │  │ CONFIRMADOS      │  │ PENDENTES        │  │ ERROS           │
│ (3 meses)       │  │ (3 meses)        │  │ (3 meses)        │  │ (3 meses)       │
│                 │  │                  │  │                  │  │                 │
│    1.000        │  │      838         │  │      153         │  │       9         │
│                 │  │                  │  │                  │  │                 │
│  Taxa: 84%      │  │ Taxa suc.: 84%   │  │  0 processando   │  │  Taxa: 1%       │
└─────────────────┘  └─────────────────┘  └─────────────────┘  │  [Ver detalhes] │
                                                                  └─────────────────┘
```

| Card | Valor principal | Detalhe / rodapé |
|------|----------------|-----------------|
| Processados | `totals.total` | `taxa de sucesso: XX%` |
| Confirmados | `totals.confirmed` | *(sem detalhe)* |
| Pendentes | `totals.pending` | *(sem detalhe — "em processamento" não se aplica a stats mensais)* |
| Erros | `totals.failed` | `taxa de erro: X%` + botão `Ver detalhes` → `/logs?status=failed` (visível só se `failed > 0`) |

**Estilo:**
- Reutilizar classes `.dashboard-kpi-card` e `.dashboard-kpi-card.danger` existentes
- O card de Erros recebe `danger` quando `failed > 0`

### 3.4 Seção "Consumo por Cliente"

```
┌──────────────────────────────────────────────────────────────┐
│ Consumo por Cliente                  Buscar: [__________]    │
│                                                               │
│  Cliente       │ Processados │ Confirmados │ Pendentes │ Erros │
│  ──────────────┼─────────────┼─────────────┼───────────┼───── │
│  Rayner        │    1.000    │     838     │    153    │   9  │
│  Cliente B     │      430    │     420     │      8    │   2  │
│                                                               │
│  [Anterior]   Página 1 de 2   [Próxima]     Linhas: [10 ▾]  │
└──────────────────────────────────────────────────────────────┘
```

**Colunas da tabela:**

| Coluna | Fonte | Alinhamento |
|--------|-------|-------------|
| Cliente | `clientName` — link para `/logs?tenantId={id}` | esquerda |
| Processados | `totals.total` | direita |
| Confirmados | `totals.confirmed` | direita |
| Pendentes | `totals.pending` | direita |
| Erros | `totals.failed` | direita |

**Comportamento:**
- Ordenada por `total` descendente (fixo — sem ordenação por coluna nesta versão)
- Busca por nome client-side: filtra `clientName` por substring, case-insensitive
- Paginação client-side: 10/20/50/Todas
- Apenas clientes com `total > 0` são exibidos
- Se a busca não retornar resultados: mensagem "Nenhum cliente encontrado para '{termo}'"

**Nome do link:** ao clicar no nome do cliente na tabela, navegar para `/logs?tenantId={tenantId}` (drilldown para logs daquele cliente).

### 3.5 Rodapé admin

```
Modo admin: indicadores incluem todos os tenants e usuários da base.
```
Exibido apenas quando `userProfile?.role === 'admin'`. Manter a classe `.dashboard-footnote` existente.

---

## 4. Estados da UI

### 4.1 Carregando

- 4 cards com skeleton animado (`.dashboard-kpi-card` com conteúdo substituído por `<div style={SKELETON_STYLE} />`)
- Tabela substituída por 5 linhas de skeleton
- Botão "Atualizar" desabilitado com texto "Carregando..."

### 4.2 Sem dados no período

Quando `stats` está vazio ou todos os `totals.total === 0`:

```
┌────────────────────────────────────┐
│  📦                                │
│  Nenhum XML processado no período  │
│  selecionado.                      │
│                                    │
│  [Ir para Upload]                  │
└────────────────────────────────────┘
```

Botão "Ir para Upload" navega para `/upload`.

### 4.3 Dados anteriores ao deploy

Quando nenhum documento `consumption_stats` existir para um mês (período anterior à implantação da feature), os campos virão como `0`. Exibir banner informativo **apenas uma vez, no topo da tabela**:

```
ℹ️  Dados de consumo acumulado disponíveis a partir de {mês do primeiro documento encontrado}.
    Meses anteriores exibem zero pois esta métrica passou a ser registrada nesta data.
```

Lógica: se todos os meses do período retornarem `total === 0` mas existirem logs na coleção `integration_logs`, inferir que é data anterior ao deploy. Implementação simples: verificar se todos os meses retornados têm `total === 0` e `updatedAt` ausente → exibir o banner.

### 4.4 Erro de carregamento

Quando o callable falhar:

```
┌────────────────────────────────────┐
│  ⚠️  Erro ao carregar dados        │
│  Não foi possível buscar as        │
│  estatísticas de consumo.          │
│                                    │
│  [Tentar novamente]                │
└────────────────────────────────────┘
```

Botão "Tentar novamente" dispara novo `fetchConsumptionStats`.

---

## 5. O que remover da DashboardPage atual

| Elemento | Ação |
|----------|------|
| Componente `TenantStatusSection` | Remover completamente (função + JSX) |
| Seção "Gráficos Operacionais" | Remover completamente |
| Seção "Consumo por Cliente" (barras horizontais) | Remover — substituída pela tabela |
| Estado `clientSnapshots` | Remover |
| Estado `topClientsLimit`, `clientSearch` (chart) | Remover o de gráfico; manter `clientSearch` para tabela |
| Toolbar "Clientes no gráfico" | Remover |
| Chamadas `fetchIntegrationLogs` | Remover todas |
| `buildPieGradient`, `StatusChartDatum`, funções de chart | Remover |
| Período `'today'` e `'7d'` e `'all'` | Substituir por `'1m'`, `'3m'`, `'6m'`, `'12m'` |
| `getPeriodMeta`, `inRange` | Remover — substituídas por `buildMonthKeys` |

---

## 6. O que NÃO muda

- Estilo visual geral (classes CSS `.dashboard-shell`, `.dashboard-hero`, `.dashboard-kpi-card`, `.dashboard-table`, `.dashboard-footnote`)
- Seletor de ambiente e cliente na NavBar
- Link "Ver detalhes" no card de Erros
- Paginação da tabela (mesma lógica, mesmos controles)

---

## 7. Fora do escopo desta versão (v2)

- Coluna "Comparativo vs período anterior" na tabela
- Gráfico de tendência mensal (linha temporal)
- Export CSV / Excel
- Filtro por modelo (NF-e 55 vs CT-e 57) na tabela
- Dashboard para o próprio cliente (tenant-facing portal)
- Migração retroativa de dados históricos dos logs para `consumption_stats`

---

## 8. Ordem de implementação sugerida

1. **Backend — `consumption_stats`:**
   - Criar função `incrementConsumptionStat()` em `stateManager.ts`
   - Adicionar chamada em `createIntegrationState()` (campo `total`)
   - Adicionar chamada em `transitionState()` para CONFIRMED e FAILED

2. **Backend — callable:**
   - Criar `functions/src/callables/getConsumptionStats.ts`
   - Exportar em `functions/src/index.ts`

3. **Frontend — serviço:**
   - Criar `hosting/src/services/consumptionService.ts`

4. **Frontend — tela:**
   - Refatorar `hosting/src/pages/DashboardPage.tsx` conforme seção 5 (remoções) e seção 3 (nova estrutura)
