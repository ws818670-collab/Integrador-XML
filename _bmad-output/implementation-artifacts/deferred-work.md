# Deferred Work

## Deferred from: Dashboard de Consumo v2 (2026-06-15)

- **Admin sem paginação em `tenants.get()`** (`getConsumptionStats.ts`): a função lê todos os tenants em uma chamada sem `limit()`. Para ~10 clientes, sem impacto. Se escalar para 100+ tenants com 12 meses, pode atingir timeout de 60s da Cloud Function. Adicionar paginação/chunking quando o número de tenants crescer.
- **`total` incrementado na criação, não na conclusão** (`stateManager.ts:createIntegrationState`): XMLs criados mas que nunca chegam ao estado terminal (ex: falha de rede logo após upload) geram um `pending` fantasma que nunca some. Decisão intencional de design (`pending = total - confirmed - failed`). Se isso se tornar ruído no dashboard, migrar o incremento de `total` para a transição `PENDING → PROCESSING` em vez da criação do estado.
- **Acesso não-admin depende das regras Firestore em `users/{uid}`**: se as regras do Firestore permitirem que o usuário escreva no próprio documento, ele pode manipular `allowedClientIds` para ver stats de outros tenants. Pré-existente — verificar e endurecer as security rules do Firestore para o path `users/{uid}` se necessário.

## Deferred from: code review of 1-5-gestao-de-usuarios-e-grupos-de-acesso (2026-06-09)

- `formatDate` com Firestore Timestamp — `listAllClients` já converte via `.toDate()`, mas se algum documento antigo vazar sem conversão o display quebra com "Invalid Date". Corrigir na camada de deserialização.
- `onRefresh` inline arrow recriada a cada render — `GroupsManagement` não usa em dep array hoje; sem impacto atual. Envolver em `useCallback` numa refatoração futura do AdminPage.
- `AuditLogger.log` await após Firestore update — o `AuditLogger` já tem try/catch interno que engole erros; baixo risco hoje. Revisar quando AuditLogger for refatorado para garantir que exceções internas não vazem.
- Tab routing re-aciona fetch de usuários a cada navegação back/forward — comportamento correto com cleanup via `cancelled`, é performance concern não-crítico. Adicionar cache de curta duração quando o AdminPage for refatorado.
- Tenant otimista em `handleCreateTenant` sem `enabledModels` — campo opcional (`string[]?`) sem impacto visível hoje. Incluir `enabledModels: ['55', '57']` no objeto otimista na próxima revisão do handler.

## Deferred from: code review of 1-4-gestao-de-tenants-pelo-admin (2026-06-09)

- `formatDate(unknown)` — `formatDate` aceita `unknown` e faz cast manual; se um `Timestamp` do Firestore vazar, renderiza "Invalid Date". Baixo risco hoje pois `listAllClients` converte via `.toDate()`. Corrigir na camada de deserialização de `listAllClients`.
- `userProfile!.uid` non-null assertion em `handleCreateTenant` — race condition de timing extremamente improvável; a guarda de role impedindo render nulo cobre o caso prático. Endereçar quando AppProvider for refatorado.
- CNPJ exibido sem formatação após edição — backend faz strip de dígitos mas não há formatter de leitura no frontend; tenants editados mostram "12345678000190" em vez de "12.345.678/0001-90". Criar utilitário `formatCNPJ(raw)` e aplicar na listagem.
- Sem validação de tamanho/dígito verificador do CNPJ — tanto no frontend (campo livre) quanto no backend (só strip de `/\D/g`). Adicionar validação de 14 dígitos + algoritmo de verificação.
- `enabledModels` aceito sem validação de valores permitidos — qualquer string pode ser armazenada no array. Adicionar allowlist `['55', '57']` no backend.
- Snapshot `before` contém documento completo no audit log — campos sensíveis podem vazar para quem lê os logs de auditoria. Avaliar mascaramento de campos sensíveis no `AuditLogger`.
- `sendCurrentUserPasswordResetEmail` adicionada sem re-autenticação — sessão comprometida permite disparar e-mail de reset. Adicionar `reauthenticateWithCredential` antes de ações sensíveis ou remover da `authService.ts` se não for usada.
- `clearCache('clients_all')` não invalida a lista em memória do `AppProvider` (`state.clients.list`) — o seletor de tenant na NavBar fica stale até o próximo login após mutações do admin. Emitir evento/callback do `authService` para forçar re-fetch no `AppProvider`.
