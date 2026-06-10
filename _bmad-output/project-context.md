---
project_name: 'Integrador-XML'
user_name: 'Blissful-adoring-lamport'
date: '2026-06-08'
sections_completed: ['technology_stack', 'language_rules', 'framework_rules', 'testing_rules', 'quality_rules', 'workflow_rules', 'anti_patterns']
status: 'complete'
rule_count: 42
optimized_for_llm: true
---

# Project Context for AI Agents

_Este arquivo contém regras e padrões críticos que agentes de IA devem seguir ao implementar código neste projeto. Foco em detalhes não óbvios que agentes podem perder._

---

## Technology Stack & Versions

### Backend (Firebase Functions)
- Node.js: 22
- TypeScript: ~5.3.x | target: ES2020 | module: CommonJS | strict: true | noImplicitAny: false
- firebase-functions: 7.2.5
- firebase-admin: 13.8.0
- xml2js: 0.6.x
- axios: 1.6.x
- @google-cloud/secret-manager: 5.6.x
- @google-cloud/tasks: 6.2.x
- node-cron: 3.0.x
- xlsx: 0.18.x

### Frontend (Firebase Hosting)
- TypeScript: ~5.9.x | ESM (type: "module") | tsc + vite build
- React: 19.2.x
- React Router DOM: 7.13.x
- Vite: 7.2.x
- Tailwind CSS: 4.1.18
- firebase (client SDK): 10.14.x

### Infrastructure
- Firebase Hosting (SPA com rewrite catch-all para /index.html)
- Firestore (banco de dados principal)
- Cloud Storage (armazenamento de XMLs e JSONs)
- Google Secret Manager (credenciais sensíveis)
- Google Cloud Tasks (polling assíncrono)
- Ambiente: sandbox | production

## Critical Implementation Rules

### Framework-Specific Rules

#### React — State Management
- Estado global centralizado em `GlobalAppState` via `AppContext` (AppProvider.tsx).
- NUNCA acessar contexto diretamente — usar o hook `useAppContext()` ou hooks derivados.
- Atualizações de estado SEMPRE usam spread do estado anterior: `setState(prev => ({ ...prev, substate: { ...prev.substate, field: value } }))`.
- Actions são memoizadas com `useCallback` — ao adicionar novas actions, envolver em `useCallback`.
- Preferências do usuário são persistidas no Firestore via `saveUserPreferences()` a cada mudança.

#### React — Componentes e Roteamento
- Roteamento via React Router DOM 7 — `<BrowserRouter>` na raiz (App.tsx).
- Estrutura: `components/` (UI reutilizável) | `pages/` (com rota) | `hooks/` (lógica) | `services/` (chamadas externas) | `context/` (estado global) | `types/` (interfaces) | `utils/` (helpers).
- CSS global importado em App.tsx — cada feature tem seu próprio arquivo em `styles/`.
- Temas e densidade aplicados via hooks `useTheme` e `useDensity` no AppProvider.

#### Firebase Functions — Padrões obrigatórios
- Toda função que acessa dados de tenant DEVE chamar `requireTenantAccess(tenantId, request.auth)` antes de qualquer operação.
- Usar helpers `tenantCollection(tenantId, 'col')` e `tenantDoc(tenantId, 'col', 'docId')` — NUNCA construir paths Firestore manualmente.
- Path padrão Firestore: `/tenants/{tenantId}/{collection}/{docId}`.
- Path padrão Storage: `{tenantId}/nfe-{modelo}/{subfolder}/{filename}`.
- Funções callable DEVEM verificar `request.auth` no início e lançar `unauthenticated` se ausente.

#### Avalara Brasil
- Dois ambientes: `sandbox` (api-gateway.sandbox.avalarabrasil.com.br) e `production` (api-gateway.avalarabrasil.com.br).
- Token Avalara cacheado no Firestore por 24h — usar `AvalaraTokenManager`, não autenticar diretamente.
- NFe Modelo 55 → `convertNFe55()` | CTe Modelo 57 → `convertCTe57()`.
- CTe exige campo `operacao: 0 | 1` (entrada/saída) — obrigatório no payload.

### Testing Rules

- Não há testes automatizados configurados (sem jest/vitest) — validação é manual via emulador.
- Testar Cloud Functions localmente: `npm run serve` (pasta `functions/`) inicia o emulador.
- Credenciais de teste: `clientId` ou `clientSecret` contendo "test" ativa mock mode no emulador (bloqueado em produção).
- Rodar frontend + functions juntos: `npm run dev` na raiz (usa `concurrently`).
- Build QA: `npm run build:qa` → `npm run deploy:qa` (projeto: integrador-xml-qa).
- Build produção: `npm run build:prod` → `npm run deploy:prod` (projeto: integrador-xml).

### Code Quality & Style Rules

#### Nomenclatura
- Componentes React: PascalCase (ex: `XMLUploadPanel.tsx`, `LogDetail.tsx`).
- Hooks: camelCase com prefixo `use` (ex: `useAuth.ts`, `useLogs.ts`).
- Services/utils/types: camelCase (ex: `xmlService.ts`, `authService.ts`).
- Cloud Functions callables: camelCase no arquivo e no export (ex: `processXMLDirect`, `uploadXML`).
- Arquivos de callable: pasta `functions/src/callables/` — um arquivo por função exportada.
- Services do backend: pasta `functions/src/services/` — classes PascalCase.

#### Organização de Imports
- Backend: imports de firebase-functions e firebase-admin sempre no topo.
- Frontend: bibliotecas externas → imports internos → imports de tipos (`import type`).
- Barrel exports usados em `context/index.ts`, `hooks/index.ts`, `utils/index.ts`.

#### Linting & Formatação
- Rodar `npm run lint` na raiz antes de commitar.
- Rodar `npm run format` para formatar `**/*.{ts,tsx,json,md}`.
- Frontend: ESLint 9.x com flat config (`eslint.config.js`).
- Backend: ESLint 8.x com `.eslintrc` style.

#### Comentários
- Comentários em português no backend (padrão do codebase).
- Não comentar o óbvio — focar em decisões de design ou workarounds não óbvios.

### Development Workflow Rules

#### Deploy
- Deploy direto em produção via `npm run deploy:prod` (sem CI/CD intermediário).
- Functions têm `predeploy` no `firebase.json` — build roda automaticamente no deploy.
- Projeto Firebase QA: `integrador-xml-qa` | Produção: `integrador-xml`.

#### Git
- Branch principal: `main`.
- Commits seguem padrão convencional: `feat:`, `fix:`, `perf:`, `refactor:`, `chore:`.

#### Workspaces
- npm workspaces — `npm install` na raiz instala tudo.
- Instalar em workspace específico: `npm install <pkg> --workspace=functions` ou `--workspace=hosting`.
- `npm run build` na raiz builda functions + hosting em paralelo.

#### Emulador
- `firebase emulators:start` para rodar localmente.
- `FUNCTIONS_EMULATOR=true` é definido automaticamente — libera modo teste de credenciais.

### Critical Don't-Miss Rules

#### Segurança — Credenciais
- ❌ NUNCA salvar `clientSecret` no Firestore — sempre no Google Secret Manager.
- ❌ NUNCA logar `clientSecret` ou tokens de acesso no console.
- ✅ Credenciais Avalara: `clientId` no Firestore (`/tenants/{id}/credentials/{env}`), `clientSecret` no Secret Manager.
- ✅ Para recuperar credenciais completas: usar `getCompleteCredentials(tenantId, environment)`.

#### Segurança — Acesso Multi-tenant
- ❌ NUNCA acessar dados de um tenant sem chamar `requireTenantAccess()` primeiro.
- ❌ NUNCA construir paths Firestore manualmente — usar `tenantCollection()` / `tenantDoc()`.
- Admins verificados por `auth.token.role === 'admin'` (custom claim).
- Usuários comuns verificados por `clientIds`, `allowedClientIds` ou `groupIds` em `/users/{uid}`.

#### Máquina de Estados da Integração
- Estados válidos: `PENDING → PROCESSING → SENT → confirmed | rejected | FAILED`.
- Toda transição DEVE passar por `StateManager.transitionState()` + `AuditLogger.logStateTransition()`.
- ❌ NUNCA atualizar `status` diretamente no Firestore sem passar pela máquina de estados.

#### Idempotência
- XMLs deduplicados por hash via `IdempotencyManager.checkIdempotency()` antes de processar.
- Reprocessamento é permitido — incrementa retry count mas não bloqueia o fluxo.

#### Batches Firestore
- Limite: 500 operações por batch — sempre usar chunks de 500 em operações em massa.
- Pattern: `for (let i = 0; i < items.length; i += 500) { const batch = db.batch(); items.slice(i, i+500).forEach(...); await batch.commit(); }`.

#### Polling Assíncrono
- Após envio ao Avalara, enfileirar via `TaskQueueManager.enqueuePollingTask()` — não fazer polling síncrono.
- Cloud Functions têm timeout de 2 minutos — polling longo DEVE ser assíncrono via Cloud Tasks.

#### Validação de XML
- Sempre validar com `XMLValidator.validateQuick()` (tamanho/formato) antes de qualquer processamento.
- Limite: 10MB por arquivo XML.
- Depois: `XMLValidator.validate(xmlContent, modelo)` para validação completa.

#### Storage — Paths
- XMLs: `{tenantId}/nfe-{modelo}/` | JSONs enviados: `{tenantId}/nfe-{modelo}/json-enviados/`.
- ❌ NUNCA criar paths sem `tenantId`.

### Language-Specific Rules (TypeScript)

#### Backend (functions/)
- Módulo é CommonJS — `esModuleInterop: true` permite `import X from 'y'`, mas output é `.js` CommonJS.
- `noImplicitAny: false` — tipagem explícita recomendada mas `any` é tolerado no backend.
- Usar `error instanceof Error ? error.message : String(error)` em todos os catch blocks.
- Erros de Cloud Function DEVEM ser lançados como `functions.https.HttpsError`, nunca como `Error` puro.
- Não misturar `admin.firestore.Timestamp.now()` e `new Date()` no mesmo documento — escolher um padrão por campo.

#### Frontend (hosting/)
- Módulo é ESM (`"type": "module"`) — imports devem usar paths resolvíveis pelo Vite.
- Componentes React: `.tsx` | Hooks/services/utils: `.ts`.
- Importar apenas tipos com `import type { Foo } from './types'`.
- Hooks customizados DEVEM ter prefixo `use`.
- Não usar `React.FC` — declarar componentes como funções normais com tipagem explícita dos props.

---

## Usage Guidelines

**Para Agentes de IA:**
- Ler este arquivo antes de implementar qualquer código neste projeto.
- Seguir TODAS as regras exatamente como documentado.
- Em caso de dúvida, preferir a opção mais restritiva.
- Atualizar este arquivo se novos padrões emergirem.

**Para Humanos:**
- Manter este arquivo lean e focado nas necessidades dos agentes.
- Atualizar quando a stack tecnológica mudar.
- Revisar periodicamente para remover regras desatualizadas.

_Última atualização: 2026-06-08_
