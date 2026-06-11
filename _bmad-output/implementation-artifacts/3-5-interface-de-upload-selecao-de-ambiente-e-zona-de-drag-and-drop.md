---
baseline_commit: 8306a653e3a2fa12d81dc1746bdd652ba9cc3485
---

# História 3.5: Interface de Upload — Seleção de Ambiente e Zona de Drag-and-Drop

**Épico:** 3 — Upload, Validação e Integração de XMLs Fiscais
**Status:** review

## Story

Como operador,
Quero fazer upload de múltiplos XMLs com validação visual imediata e confirmação explícita do ambiente,
Para que eu nunca envie acidentalmente para produção e saiba instantaneamente quais arquivos são válidos.

## Acceptance Criteria

1. Rota `/upload` existe e renderiza `UploadPage`
2. Badge de ambiente (SANDBOX/PRODUÇÃO) exibido abaixo do título da página, além do topbar
3. Ao trocar para produção via topbar, diálogo com título em vermelho, nome do tenant ativo e botão `button-danger` — Escape cancela sem alterar ambiente
4. Zona de drag-and-drop funcional; cada arquivo recebe card inline com nome, tamanho e status (✅ válido / ❌ inválido com motivo)
5. Arquivos acima de 10MB exibem badge "Arquivo excede 10MB" e ficam desabilitados para envio
6. Arquivos inválidos não bloqueiam o envio dos válidos
7. Botão "Processar X arquivos" conta apenas arquivos válidos
8. Overlay de progresso com contador "Processando 1 de X...", "2 de X..."
9. Botão Cancelar disponível até o envio ao Avalara ser iniciado por arquivo
10. Ao terminar, redireciona automaticamente para `/logs`
11. Toast não-destrutivo "N arquivo(s) rejeitado(s)" para erros de backend; detalhe inline no card
12. Fluxo usa novos callables: `uploadXML` (Story 3.1) → `{ logId }` → `processXMLDirect` (Story 3.2) com `{ logId }`

## Tasks / Subtasks

- [x] Task 1: Adicionar `uploadAndProcessXML()` em `xmlService.ts`
  - [x] Chama `uploadXML` com `{ modelo, fileName, content, tenantId, environment }` → `{ logId }`
  - [x] Chama `processXMLDirect` com `{ tenantId, logId }` → `{ integrationId }`

- [x] Task 2: Atualizar `XMLUploadPanel.tsx`
  - [x] Adicionar prop `onValidationChange?: (validFiles: File[], invalidCount: number) => void`
  - [x] Chamar após cada rodada de validação

- [x] Task 3: Atualizar `Topbar.tsx`
  - [x] Substituir `window.confirm()` por diálogo inline com título vermelho, nome do tenant, botão danger
  - [x] Escape cancela sem alterar ambiente

- [x] Task 4: Criar `UploadPage.tsx`
  - [x] Badge de ambiente abaixo do título (informativo)
  - [x] Seletor de modelo (NF-e 55 / CT-e 57) e operação CTe
  - [x] `XMLUploadPanel` com `onValidationChange`
  - [x] Botão "Processar X arquivos" (somente válidos)
  - [x] Overlay de progresso "Processando N de M..."
  - [x] Botão Cancelar (até início do envio Avalara por arquivo)
  - [x] Toast para erros de backend por arquivo
  - [x] Redirect automático para `/logs` ao terminar

- [x] Task 5: Atualizar `AppContent.tsx`
  - [x] Adicionar rota `/upload` → `UploadPage`
  - [x] Adicionar `/upload` ao PAGE_TITLES em `Topbar.tsx`

- [x] Task 6: Build e verificação

## Dev Notes

### Decisões de Design

- `/upload` é nova rota; `MainPage` em `/` mantida para backward compat (não removida)
- Badge abaixo do título é informativo (não interativo) — a troca de ambiente ocorre via topbar
- O diálogo de confirmação de produção é inline no `Topbar.tsx` (não componente separado)
- `XMLUploadPanel` expõe `onValidationChange` chamando com `(validFiles, invalidCount)` após cada validação
- Cancelamento: flag `cancelledRef` (useRef) verificada entre arquivos, antes de chamar `processXMLDirect`
- Após envio Avalara (processXMLDirect retorna), o arquivo atual não pode ser cancelado
- Erros de backend: toast "N arquivo(s) rejeitado(s)" + inline no card (via `fileErrors` state)
- O fluxo usa `uploadAndProcessXML()` do xmlService que encadeia os dois callables

## Dev Agent Record

### Completion Notes

- `uploadAndProcessXML()` adicionado em xmlService.ts com os dois novos callables
- `XMLUploadPanel` atualizado com `onValidationChange` prop
- `Topbar` atualizado: dialog inline substituindo `window.confirm()`
- `UploadPage.tsx` criado com todas as funcionalidades do AC
- Rotas e PAGE_TITLES atualizados
- Build executado com sucesso

## File List

- `hosting/src/services/xmlService.ts` — adicionado `uploadAndProcessXML()`
- `hosting/src/components/XMLUploadPanel.tsx` — adicionado prop `onValidationChange`
- `hosting/src/components/Topbar.tsx` — dialog inline para troca de ambiente
- `hosting/src/pages/UploadPage.tsx` — criado
- `hosting/src/AppContent.tsx` — rota `/upload` adicionada

## Change Log

- 2026-06-11: Story 3.5 implementada — UploadPage com drag-drop, progresso, cancelamento e novos callables
