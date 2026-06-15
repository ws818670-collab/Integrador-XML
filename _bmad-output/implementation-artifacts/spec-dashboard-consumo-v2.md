---
title: 'Dashboard de Consumo v2 — Fonte Persistente'
type: 'feature'
created: '2026-06-15'
status: 'done'
baseline_commit: '8fcdb6e74780530c33aabaa09b81ee53d3f9ee74'
context:
  - '{project-root}/_bmad-output/planning-artifacts/ux-dashboard-consumo-v2.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O Dashboard atual calcula todos os KPIs e estatísticas lendo `integration_logs`, cuja retenção é de 90 dias — tornando o histórico de consumo temporário e a tela inutilizável para relatórios de uso de longo prazo.

**Approach:** Criar uma coleção Firestore `consumption_stats/{YYYY-MM}` incrementada em tempo real pelo `StateManager`; expor os dados via callable `getConsumptionStats`; substituir toda a lógica de logs do `DashboardPage` por chamadas ao novo serviço de consumo, removendo também os gráficos e a seção de integrações recentes.

## Boundaries & Constraints

**Always:**
- Incrementos em `consumption_stats` são fire-and-forget: nunca lançar erro nem bloquear o fluxo principal do `StateManager`.
- Usar `FieldValue.increment(1)` + `set(..., { merge: true })` — nunca ler antes de escrever.
- O callable deve verificar `request.auth` e usar `requireTenantAccess` / role-check antes de acessar dados de qualquer tenant.
- Remover completamente o import de `fetchIntegrationLogs` do `DashboardPage.tsx` — zero chamadas a logs nessa página.
- Manter `fetchIntegrationLogs` intacto em `xmlService.ts`, `AppProvider.tsx` e `useLogs.ts` (não são escopo desta spec).

**Ask First:**
- Se a estrutura de `tenants` no Firestore não permitir listar todos os tenants pelo admin (ex: coleção ausente ou permissão), HALT antes de implementar a lógica admin do callable.

**Never:**
- Migração retroativa de logs para `consumption_stats` — meses anteriores ao deploy ficam em zero.
- Adicionar gráficos ou coluna "comparativo" no Dashboard redesenhado.
- Alterar `processPollingTask.ts` ou `processXMLDirect.ts` diretamente — os incrementos entram apenas via `StateManager`.

## I/O & Edge-Case Matrix

| Cenário | Input / Estado | Saída / Comportamento | Error Handling |
|---------|---------------|----------------------|----------------|
| XML recebido | `createIntegrationState()` chamado | `consumption_stats/{YYYY-MM}.total += 1` | fire-and-forget, erro só logado |
| XML confirmado | `transitionState(_, _, 'CONFIRMED')` | `confirmed += 1` + `modelo55` ou `modelo57 += 1` | fire-and-forget |
| XML falhou | `transitionState(_, _, 'FAILED')` | `failed += 1` | fire-and-forget |
| Admin busca stats | `getConsumptionStats({ months: ['2026-06'] })` | Stats de todos os tenants, campo `pending` derivado | PromiseAllSettled, tenant com erro retorna zeros |
| Não-admin busca stats | mesmo callable | Apenas tenants do `allowedClientIds` do usuário | idem |
| Mês sem documento | tenant sem doc para o mês | Tratar como `{ total:0, confirmed:0, failed:0, modelo55:0, modelo57:0 }` | sem erro |
| Dashboard sem dados | todos os totals === 0 | Empty state com link para `/upload` | N/A |
| Callable falha | erro de rede / auth | Banner de erro + botão "Tentar novamente" | catch no frontend, não travar a página |

</frozen-after-approval>

## Code Map

- `functions/src/services/stateManager.ts` — adicionar `incrementConsumptionStat()` + chamadas em `createIntegrationState()` e `transitionState()`
- `functions/src/callables/getConsumptionStats.ts` — novo callable (criar)
- `functions/src/index.ts` — exportar `getConsumptionStats`
- `hosting/src/services/consumptionService.ts` — novo serviço frontend (criar)
- `hosting/src/pages/DashboardPage.tsx` — refatoração completa: remover código de logs/gráficos, usar `consumptionService`

## Tasks & Acceptance

**Execution:**

- [ ] `functions/src/services/stateManager.ts` — adicionar função privada estática `incrementConsumptionStat(tenantId, fields, modelo?)` usando `tenantDoc(tenantId, 'consumption_stats', getMonthKey()).set({...fields_incrementados}, {merge:true})`; chamar com `{total:1}` no final de `createIntegrationState()`; chamar com `{confirmed:1, modelo55/57:1}` quando `toState === 'CONFIRMED'` em `transitionState()`; chamar com `{failed:1}` quando `toState === 'FAILED'` em `transitionState()` — garantir que os awaits sejam wrapped em try/catch sem re-throw

- [ ] `functions/src/callables/getConsumptionStats.ts` — criar callable `onCall` que: (1) verifica `request.auth`, (2) valida `months: string[]` (max 12 itens, formato `YYYY-MM`), (3) determina lista de tenant IDs (admin = query `/tenants`, não-admin = `allowedClientIds` do `/users/{uid}`), (4) para cada tenant+mês lê `consumption_stats/{YYYY-MM}` com `Promise.allSettled`, (5) soma meses por tenant, (6) calcula `pending = total - confirmed - failed`, (7) retorna lista ordenada por `total` desc com campos `{ tenantId, clientName, totals: { total, confirmed, failed, pending, modelo55, modelo57 } }`

- [ ] `functions/src/index.ts` — adicionar `export { getConsumptionStats } from './callables/getConsumptionStats'`

- [ ] `hosting/src/services/consumptionService.ts` — criar; exportar `fetchConsumptionStats(months: string[]): Promise<ConsumptionStatItem[]>` (chama callable) e `buildMonthKeys(period: '1m'|'3m'|'6m'|'12m'): string[]` (gera array de meses `YYYY-MM` do mês atual para trás)

- [ ] `hosting/src/pages/DashboardPage.tsx` — remover: import `fetchIntegrationLogs`, componente `TenantStatusSection`, estado `clientSnapshots`/`topClientsLimit`/`buildPieGradient`/`StatusChartDatum`/gráficos/seção operacional; substituir lógica de período por `'1m'|'3m'|'6m'|'12m'`; adicionar `useEffect` que chama `fetchConsumptionStats(buildMonthKeys(period))`; manter os 4 KPI cards (totals derivados do novo serviço); manter tabela "Estatísticas por Cliente" renomeada para "Consumo por Cliente" com colunas Cliente/Processados/Confirmados/Pendentes/Erros; adicionar estados loading (skeleton), vazio (link upload) e erro (banner + retry)

**Acceptance Criteria:**

- Dado que um XML é enviado, quando `createIntegrationState()` executa, então o documento `consumption_stats/{YYYY-MM}` do tenant tem `total` incrementado (verificável no Firestore Console)
- Dado que o Avalara confirma um XML, quando `transitionState(_, _, 'CONFIRMED')` executa, então `confirmed` e `modelo55` ou `modelo57` são incrementados
- Dado que um XML falha, quando `transitionState(_, _, 'FAILED')` executa, então `failed` é incrementado
- Dado que um admin abre o Dashboard, quando os dados carregam, então a Network tab do browser mostra chamadas ao callable `getConsumptionStats` e zero chamadas a `fetchIntegrationLogs`
- Dado que o período é "Últimos 3 meses", quando o Dashboard carrega, então os KPI cards somam os dados dos 3 meses correntes
- Dado que não há dados no período, quando o Dashboard carrega, então exibe empty state com link "Ir para Upload"
- Dado que o callable falha, quando o Dashboard tenta carregar, então exibe banner de erro com botão "Tentar novamente"
- Dado que o usuário clica no nome de um cliente na tabela, quando o link é ativado, então navega para `/logs?tenantId={id}`
- Dado que `failed > 0`, quando o card de Erros é exibido, então o botão "Ver detalhes" aparece e navega para `/logs?status=failed`

## Spec Change Log

## Design Notes

**`incrementConsumptionStat` — padrão de incremento:**
```typescript
// Em stateManager.ts — chamar no final de createIntegrationState e transitionState
private static async incrementConsumptionStat(
  tenantId: string,
  fields: Partial<Record<'total'|'confirmed'|'failed'|'modelo55'|'modelo57', true>>
): Promise<void> {
  try {
    const monthKey = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    })();
    const inc = admin.firestore.FieldValue.increment(1);
    const updates: Record<string, unknown> = {
      tenantId,
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      updatedAt: admin.firestore.Timestamp.now(),
    };
    for (const f of Object.keys(fields)) updates[f] = inc;
    await tenantDoc(tenantId, 'consumption_stats', monthKey).set(updates, { merge: true });
  } catch (err) {
    console.error('[ConsumptionStats] incremento falhou:', err);
  }
}
```

**Callable — listar tenants (admin):**
Usar `admin.firestore().collection('tenants').get()` para listar todos os tenant IDs quando `auth.token.role === 'admin'`. O campo `clientName` vem do documento do tenant (campo `name` ou `displayName`).

**Frontend — período para meses:**
```typescript
// buildMonthKeys('3m') → ['2026-06', '2026-05', '2026-04']
function buildMonthKeys(period: '1m'|'3m'|'6m'|'12m'): string[] {
  const n = { '1m':1, '3m':3, '6m':6, '12m':12 }[period];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  });
}
```

## Suggested Review Order

**Persistência de dados (ponto de entrada — maior risco arquitetural)**

- Método fire-and-forget: `FieldValue.increment` + `set(merge:true)` sem leitura prévia
  [`stateManager.ts:314`](../../functions/src/services/stateManager.ts#L314)

- Helper de chave mensal `YYYY-MM` (usado apenas pelo incremento)
  [`stateManager.ts:32`](../../functions/src/services/stateManager.ts#L32)

- Incremento de `total` na criação do estado — cada XML enviado conta uma vez
  [`stateManager.ts:112`](../../functions/src/services/stateManager.ts#L112)

- Incremento de `confirmed` + modelo ao atingir CONFIRMED em `transitionState`
  [`stateManager.ts:168`](../../functions/src/services/stateManager.ts#L168)

- Incremento de `failed` em `transitionWithError` (path de erro com mensagem)
  [`stateManager.ts:231`](../../functions/src/services/stateManager.ts#L231)

**Callable backend — acesso e agregação**

- Entry point: auth check, validação de meses (regex `0[1-9]|1[0-2]`), branching admin/não-admin
  [`getConsumptionStats.ts:21`](../../functions/src/callables/getConsumptionStats.ts#L21)

- Branching admin (lista todos tenants) vs não-admin (usa `allowedClientIds`)
  [`getConsumptionStats.ts:44`](../../functions/src/callables/getConsumptionStats.ts#L44)

- Agregação por tenant+mês com `Promise.allSettled` duplo aninhado; `pending` derivado
  [`getConsumptionStats.ts:76`](../../functions/src/callables/getConsumptionStats.ts#L76)

- Export do callable no index
  [`index.ts:125`](../../functions/src/index.ts#L125)

**Serviço frontend**

- `buildMonthKeys` — converte período (`1m`/`3m`/`6m`/`12m`) em array de chaves `YYYY-MM`
  [`consumptionService.ts:24`](../../hosting/src/services/consumptionService.ts#L24)

- `fetchConsumptionStats` — chama callable e retorna array tipado
  [`consumptionService.ts:34`](../../hosting/src/services/consumptionService.ts#L34)

**UI refatorada**

- `useEffect` substituído: agora chama `fetchConsumptionStats` em vez de `fetchIntegrationLogs`
  [`DashboardPage.tsx:39`](../../hosting/src/pages/DashboardPage.tsx#L39)

- KPI cards com skeleton loading inline (sem componente separado)
  [`DashboardPage.tsx:166`](../../hosting/src/pages/DashboardPage.tsx#L166)

- Tabela de consumo + estados vazio/busca-sem-resultado/erro
  [`DashboardPage.tsx:236`](../../hosting/src/pages/DashboardPage.tsx#L236)

## Verification

**Commands:**
- `npm run build` — expected: zero erros TypeScript em functions/ e hosting/
- `npm run lint` — expected: zero erros de lint

**Manual checks:**
- Abrir Dashboard → Network tab → confirmar que aparece chamada a `getConsumptionStats` e **nenhuma** chamada a `fetchIntegrationLogs` ou `integration_logs`
- Fazer upload de um XML → abrir Firestore Console → verificar documento criado em `/tenants/{id}/consumption_stats/{YYYY-MM}` com `total: 1`
- Aguardar confirmação ou falha do XML → verificar que `confirmed` ou `failed` foi incrementado no mesmo documento
