---
baseline_commit: 3143580fe7b691f98b055cd52d15a1c1e320def8
---

# História 3.6: Dashboard com Contadores de Status e Integrações Recentes

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** review

## Story

Como operador ou admin,
Quero ver um resumo visual do estado das integrações do meu tenant ativo ao entrar no sistema,
Para que eu saiba imediatamente se há falhas ou pendências que precisam de atenção.

## Acceptance Criteria

1. Rota `/` renderiza `DashboardPage` (não mais `MainPage`)
2. Contadores por status: PENDING, PROCESSING, SENT, confirmed, rejected, FAILED para o tenant ativo
3. Skeleton placeholders ao carregar — sem spinner (div animado shimmer)
4. Seção "Integrações Recentes" com últimas 10: badge de status, modelo, nome do arquivo, timestamp
5. Badge PRODUÇÃO em vermelho visível no topbar e sidebar quando ambiente é produção
6. Ao mudar de tenant (seletor topbar), contadores e recentes recarregam automaticamente

## Tasks / Subtasks

- [x] Task 1: Atualizar rota `/` em `AppContent.tsx` para usar `DashboardPage`
- [x] Task 2: Adicionar seção "Tenant Ativo" no topo do `DashboardPage.tsx`
  - [x] State `tenantLogs` + `tenantLogsLoading`
  - [x] useEffect: fetch quando `selectedClientId` muda
  - [x] Contadores: PENDING, PROCESSING, SENT, confirmed, rejected, FAILED
  - [x] Skeleton cards quando carregando
  - [x] Seção "Integrações Recentes" (últimas 10)
  - [x] Badge de status colorido por tipo
- [x] Task 3: Build e verificação

## Dev Notes

### Decisões de Design

- A seção de "Tenant Ativo" é adicionada ao topo do `DashboardPage` existente, sem remover a visão multi-tenant
- `fetchIntegrationLogs(tenantId, { limit: 50 })` é chamado separadamente dos `clientSnapshots` existentes
- Status normalizados: `success` mapeado para `confirmed`, ambos uppercase e lowercase suportados
- Skeleton: div animado com `animation: pulse 1.5s ease-in-out infinite` inline (sem CSS global adicional)
- Rota `/` muda de `MainPage` para `DashboardPage`; `MainPage` mantida acessível via `/?view=integration`
- Badge PRODUÇÃO no topbar e sidebar são pré-existentes (não exigem mudança nesta story)

### Status Map

| Status armazenado     | Exibido como  | Cor       |
|-----------------------|---------------|-----------|
| PENDING / pending     | Aguardando    | amber     |
| PROCESSING / processing | Processando | blue      |
| SENT                  | Enviado       | violet    |
| confirmed / success   | Confirmado    | green     |
| rejected              | Rejeitado     | orange    |
| FAILED / failed       | Falhou        | red       |

## Dev Agent Record

### Completion Notes

- Seção "Status do Tenant Ativo" adicionada no topo do DashboardPage
- 6 cards de status com skeleton quando carregando
- 10 integrações recentes com badge, modelo, filename, timestamp
- Atualiza automaticamente quando `selectedClientId` muda
- Rota `/` → DashboardPage; `/dashboard` mantida como alias
- Build executado com sucesso

## File List

- `hosting/src/pages/DashboardPage.tsx` — seção de tenant ativo adicionada
- `hosting/src/AppContent.tsx` — rota `/` alterada para DashboardPage

## Change Log

- 2026-06-11: Story 3.6 implementada — status counters + recent integrations no DashboardPage
