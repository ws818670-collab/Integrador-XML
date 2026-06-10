---
baseline_commit: 20e5a421934e916edcf56605401b7d6151de1da3
---

# História 1.3: Autenticação e Controle de Acesso Multi-Tenant

Status: review

## História

Como operador ou admin autenticado no Integrador-XML,
Quero que o sistema me redirecione ao Dashboard após login com meu primeiro tenant acessível já selecionado, e que qualquer acesso a recursos fora da minha permissão seja bloqueado corretamente tanto no frontend quanto no backend,
Para garantir isolamento multi-tenant correto, experiência de uso segura e proteção de dados fiscais de terceiros.

## Critérios de Aceite

**AC1 — Redirecionamento pós-login para Dashboard com tenant pré-selecionado:**
**Dado** que um usuário completa o login com credenciais válidas
**Quando** a autenticação é concluída com sucesso
**Então** o sistema redireciona para `/dashboard` (não para `/`)
**E** o primeiro tenant da lista `allowedClientIds` do usuário é automaticamente pré-selecionado no seletor de cliente

**AC2 — Guard de acesso a tenant não autorizado:**
**Dado** que um usuário não-admin está autenticado
**Quando** tenta selecionar ou acessar um tenant fora do seu `allowedClientIds`
**Então** o acesso é bloqueado
**E** um toast com mensagem `"Você não tem acesso a este tenant."` é exibido
**E** o tenant selecionado não é alterado

**AC3 — Verificação de autenticação em callables:**
**Dado** qualquer Cloud Function callable
**Quando** é chamada sem `request.auth` válido
**Então** lança `HttpsError('unauthenticated', 'Autenticação necessária.')` imediatamente

**AC4 — requireTenantAccess em callables de tenant:**
**Dado** qualquer Cloud Function callable que acessa dados de um tenant específico
**Quando** chamada com `request.auth` válido
**Então** `requireTenantAccess(tenantId, request.auth)` é chamada como primeira operação, antes de qualquer leitura ou escrita no Firestore

**AC5 — Admin com acesso irrestrito:**
**Dado** que o usuário possui o custom claim `role: 'admin'`
**Quando** carrega a lista de tenants no frontend
**Então** todos os tenants do sistema são carregados e acessíveis
**E** as seções ADMINISTRAÇÃO e CONFIGURAÇÕES são visíveis na sidebar (já implementado na Story 1.2)

**AC6 — Redirecionamento silencioso em rotas admin/settings:**
**Dado** que um usuário não-admin está autenticado
**Quando** navega diretamente para `/admin` ou `/settings` (por URL, bookmark etc.)
**Então** é redirecionado silenciosamente para `/dashboard`
**E** nenhum toast ou mensagem de erro é exibido
> **Nota:** Este AC **sobrescreve** o comportamento da Story 1.2 (AC11) que exibia toast. A decisão do produto é: como o menu nem mostra esses itens para não-admins, o acesso direto via URL deve ser silenciosamente ignorado.

## Tarefas / Subtarefas

- [x] **T1 — Frontend: Redirecionamento pós-login para Dashboard** (AC1)
  - [x] T1.1 — `AppContent.tsx` linha ~109: mudar `<Navigate to="/" replace />` (redirect para usuário já logado que acessa `/login`) para `<Navigate to="/dashboard" replace />`
  - [x] T1.2 — `AppContent.tsx` linha ~122: mudar `navigate(returnUrl || '/')` (redirect após login bem-sucedido) para `navigate(returnUrl || '/dashboard')`

- [x] **T2 — Frontend: Carregamento correto de clientes por `allowedClientIds`** (AC1, AC2, AC5)
  - [x] T2.1 — `AppProvider.tsx` função `loadClients()`: substituir a lógica atual de carregamento pelo fluxo correto:
    - `role === 'admin'` → `listAllClients()` (mantém comportamento atual)
    - não-admin com `allowedClientIds` não-vazio no perfil → `getClientsByIds(allowedClientIds)`
    - não-admin sem `allowedClientIds` mas com `groupIds` → `getClientsByGroups(groupIds)` para expandir grupos; combinar resultado com `getClientsByIds(clientIds)` se `clientIds` também existir
    - não-admin com apenas `clientIds` → `getClientsByIds(clientIds)` (mantém)
    - não-admin sem nenhum → lista vazia (sem acesso)
    - Importar `getClientsByGroups` de `'../services/authService'` se não estiver importado
  - [x] T2.2 — `AppProvider.tsx` `loadClients()`: após definir `clients.list`, auto-selecionar o primeiro tenant: `selectedId: clients.length > 0 ? clients[0].id : null` (atualmente sempre `null`)

- [x] **T3 — Frontend: Guard de acesso a tenant na seleção** (AC2)
  - [x] T3.1 — `AppProvider.tsx` action `selectClient(id)`: antes de atualizar `selectedId`, verificar se `id` está em `state.clients.list.map(c => c.id)`; se não estiver, chamar `showToast('Você não tem acesso a este tenant.', 'error')` e retornar sem alterar estado
  - [x] T3.2 — Para chamar `showToast` dentro de `selectClient`, usar `setState` para setar `ui.toast` diretamente (da mesma forma que `showToast` já faz), ou extrair a lógica do toast para um helper interno — **não criar dependência circular**

- [x] **T4 — Frontend: `AdminRoute` silencioso + `/settings` protegido** (AC6)
  - [x] T4.1 — `AppContent.tsx` componente `AdminRoute`: remover o `useEffect` que chama `showToast`, remover o `toastShownRef`, remover o import de `useRef` se não usado em outro lugar, remover o import de `useUI` se não usado em outro lugar
  - [x] T4.2 — `AppContent.tsx` rota `/settings`: mudar de `<PrivateRoute>` para `<AdminRoute>` — settings é admin-only (NavBar já esconde o link para não-admins; esta mudança apenas protege o acesso direto via URL)
  - [x] T4.3 — Confirmar que `AdminRoute` ainda redireciona corretamente para `/dashboard` e que o componente `PrivateRoute` é mantido para as demais rotas

- [x] **T5 — Backend: Adicionar verificações faltantes nas callables** (AC3, AC4)
  - [x] T5.1 — `functions/src/callables/saveCredentialsSecurely.ts`: após as validações de input (linha ~46), adicionar `await requireTenantAccess(tenantId, request.auth)` antes do acesso ao Firestore; importar `requireTenantAccess` de `'../services/tenantAccess'`
  - [x] T5.2 — `functions/src/callables/processXMLDirect.ts` linha ~34: substituir `throw new Error('Usuário não autenticado')` por `throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.')`
  - [x] T5.3 — `functions/src/callables/mappingPluginsCallable.ts`: após validação de inputs (linha ~66), adicionar `await requireTenantAccess(tenantId, request.auth)` antes de criar o contexto; importar `requireTenantAccess` de `'../services/tenantAccess'`

- [x] **T6 — Backend: Auditoria das demais callables** (AC3, AC4)
  - [x] T6.1 — Verificar e documentar o status das callables NÃO auditadas: `cleanupExpiredData.ts`, `externalDataQualityCallable.ts`, `processPollingTask.ts`, `createUserSecurely.ts`, `fiscalRuleVersionCallable.ts` — para cada uma, registrar: tem `request.auth` check? acessa dados de tenant? tem `requireTenantAccess`?
  - [x] T6.2 — Para qualquer callable encontrada em T6.1 que (a) acessa dados de tenant E (b) não tem `requireTenantAccess`: adicionar o check; se a callable for interna/scheduled e não recebe `request.auth`, documentar por que está isenta

## Dev Notes

### Contexto do Projeto

**Stack Frontend:** React 19.2.x, React Router DOM 7.13.x, Vite 7.2.x, firebase 10.14.x
**Stack Backend:** Node.js 22, TypeScript ~5.3.x, firebase-functions 7.2.5, firebase-admin 13.8.0
**Deploy:** `npm run deploy:prod` direto em produção após validação no emulador
**Sem testes automatizados** — validar com `npx tsc --noEmit` (zero erros) + teste manual no emulador

---

### Modelo de Permissões Multi-Tenant

O controle de acesso segue esta hierarquia:

```
UserProfile.role === 'admin'       → acessa TODOS os tenants + seções admin da UI
UserProfile.allowedClientIds[]     → campo computado: union(clientIds, grupos.clientIds[])
UserProfile.clientIds[]            → acesso direto por tenant (sem grupo)
UserProfile.groupIds[]             → acesso via grupo; grupo tem seu próprio clientIds[]
```

**Fonte de verdade do frontend:** `userProfile.allowedClientIds` (stored no Firestore `/users/{uid}`, opcional — pode não existir em perfis antigos)
**Fonte de verdade do backend:** `requireTenantAccess(tenantId, request.auth)` em `functions/src/services/tenantAccess.ts`

O campo `allowedClientIds` é atualizado no Firestore automaticamente por `refreshUserAllowedClients()` (não exportada) sempre que há mudança de grupos ou clientes. Se o campo não existir no perfil, o frontend deve computar o acesso via `getClientsByGroups(groupIds)` + `getClientsByIds(clientIds)`.

---

### Arquivos a Modificar

**Frontend:**
| Arquivo | Tipo | Tarefas |
|---|---|---|
| `hosting/src/AppContent.tsx` | MODIFICAR | T1.1, T1.2, T4.1, T4.2, T4.3 |
| `hosting/src/context/AppProvider.tsx` | MODIFICAR | T2.1, T2.2, T3.1, T3.2 |

**Backend:**
| Arquivo | Tipo | Tarefa |
|---|---|---|
| `functions/src/callables/saveCredentialsSecurely.ts` | MODIFICAR | T5.1 |
| `functions/src/callables/processXMLDirect.ts` | MODIFICAR | T5.2 |
| `functions/src/callables/mappingPluginsCallable.ts` | MODIFICAR | T5.3 |
| Callables listadas em T6.1 | VERIFICAR / MODIFICAR | T6.1, T6.2 |

---

### Estado Atual: `AppContent.tsx`

#### Problema T1.1 — Redirect para usuário já logado
```tsx
// Linha ~109 — ERRADO:
isAuthenticated ? (
  <Navigate to="/" replace />    // ← vai para Upload XML, não Dashboard
) : (
  <Login onLoginSuccess={...} />
)

// CORRETO:
isAuthenticated ? (
  <Navigate to="/dashboard" replace />
) : (
  <Login onLoginSuccess={...} />
)
```

#### Problema T1.2 — Redirect após login bem-sucedido
```tsx
// Linha ~122 — ERRADO:
navigate(returnUrl || '/')         // ← vai para Upload XML, não Dashboard

// CORRETO:
navigate(returnUrl || '/dashboard')
```

#### Problema T4.1 — `AdminRoute` mostra toast (viola AC6)
O componente `AdminRoute` atual em `AppContent.tsx` tem:
```tsx
const toastShownRef = useRef(false);
useEffect(() => {
  if (isUnauthorized && !toastShownRef.current) {
    toastShownRef.current = true;
    showToast('Você não tem acesso a esta página.', 'warning');  // ← REMOVER
  }
}, [isUnauthorized, showToast]);
```
AC6 exige redirect silencioso. Remover o `useEffect`, o `toastShownRef` e o `useUI()` do `AdminRoute`. Manter apenas o redirect `<Navigate to="/dashboard" replace />`.

#### Problema T4.2 — Rota `/settings` usa `PrivateRoute`
```tsx
// ERRADO — qualquer usuário autenticado pode acessar /settings:
<Route path="/settings" element={
  <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
    <AppLayout><Suspense><SettingsPage /></Suspense></AppLayout>
  </PrivateRoute>
} />

// CORRETO — apenas admins:
<Route path="/settings" element={
  <AdminRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
    <AppLayout><Suspense><SettingsPage /></Suspense></AppLayout>
  </AdminRoute>
} />
```

---

### Estado Atual: `AppProvider.tsx` — função `loadClients()`

```tsx
// Código atual (linhas ~460-467) — PROBLEMÁTICO:
if (userProfile.clientIds && userProfile.clientIds.length > 0) {
  clients = await getClientsByIds(userProfile.clientIds);
} else {
  // BUG: usuários com acesso via grupos (groupIds populado, clientIds vazio)
  // recebem TODOS os tenants (listAllClients()) pois caem no else
  clients = await listAllClients();
}

// Após carregar, selectedId sempre null — deve auto-selecionar clients[0]
setState((prev) => ({
  ...prev,
  clients: {
    list: clients,
    selectedId: null,   // ← MUDAR para clients.length > 0 ? clients[0].id : null
  },
}));
```

#### Substituição correta para T2.1 + T2.2:

```tsx
const isAdmin = userProfile.role === 'admin';

if (isAdmin) {
  // Admin: carrega todos os tenants
  clients = await listAllClients();
} else {
  // Não-admin: usar allowedClientIds como fonte de verdade
  const allowedIds = userProfile.allowedClientIds;

  if (allowedIds && allowedIds.length > 0) {
    // allowedClientIds já computado no Firestore — caminho feliz
    clients = await getClientsByIds(allowedIds);
  } else if (userProfile.groupIds && userProfile.groupIds.length > 0) {
    // Tem grupos mas allowedClientIds não foi computado: expandir grupos
    const groupClients = await getClientsByGroups(userProfile.groupIds);
    const directClients = userProfile.clientIds?.length
      ? await getClientsByIds(userProfile.clientIds)
      : [];
    // Deduplicar por id
    const seen = new Set<string>();
    clients = [...directClients, ...groupClients].filter(c => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  } else if (userProfile.clientIds && userProfile.clientIds.length > 0) {
    // Apenas clientIds diretos, sem grupos
    clients = await getClientsByIds(userProfile.clientIds);
  } else {
    // Sem nenhum acesso configurado
    clients = [];
  }
}

setState((prev) => ({
  ...prev,
  clients: {
    list: clients,
    selectedId: clients.length > 0 ? clients[0].id : null,  // AC1: auto-seleção
  },
}));
```

**Importação necessária** (se não estiver presente):
```tsx
import { ..., getClientsByGroups } from '../services/authService';
```

---

### Estado Atual: `AppProvider.tsx` — action `selectClient`

Localizar a action `selectClient` no useMemo de ações. Adicionar guard de acesso:

```tsx
selectClient: useCallback((id: string | null) => {
  if (id !== null) {
    // Guard: verificar se id está na lista autorizada
    const isAllowed = state.clients.list.some(c => c.id === id);
    if (!isAllowed) {
      // Emitir toast diretamente via setState (evitar dependência circular)
      setState((prev) => ({
        ...prev,
        ui: {
          ...prev.ui,
          toast: { message: 'Você não tem acesso a este tenant.', type: 'error' },
        },
      }));
      return;  // Não altera selectedId
    }
  }
  setState((prev) => ({
    ...prev,
    clients: { ...prev.clients, selectedId: id },
  }));
}, [state.clients.list]),
```

> **Atenção:** Se `selectClient` já usa `setState` para atualizar `clients.selectedId`, o padrão acima é compatível. Não criar dependência de `showToast` (que usa setState internamente) dentro de `selectClient` — usar `setState` diretamente para o toast.

---

### Estado Atual: Backend Callables — Auditoria

**Callables JÁ CORRETAS (não modificar):**

| Callable | Auth Check | requireTenantAccess | Observação |
|---|---|---|---|
| `logsQueryCallable.ts` | ✅ HttpsError | ✅ antes de query | OK |
| `deleteCredentialsSecurely.ts` | ✅ HttpsError | ✅ antes de delete | OK |
| `getSignedUrl.ts` | ✅ HttpsError | ✅ condicional por path | OK |
| `checkIntegrationStatusManual.ts` | ✅ HttpsError | ✅ antes de read | OK |
| `linkUserToClientsCallable.ts` | ✅ HttpsError | N/A | Admin-only; não lê dados de tenant |
| `uploadTenantTaxCodeMappingsExcel.ts` | ✅ HttpsError | N/A | Admin-only; opera coleção global |
| `manageRetention.ts` | ✅ HttpsError | N/A | Admin-only; cross-tenant via lifecycleManager |

**Callables COM PROBLEMAS (corrigir em T5):**

| Callable | Problema | Tarefa |
|---|---|---|
| `saveCredentialsSecurely.ts` | Sem `requireTenantAccess` — qualquer usuário autenticado pode escrever em qualquer tenant | T5.1 |
| `processXMLDirect.ts` linha ~34 | `throw new Error(...)` em vez de `HttpsError('unauthenticated', ...)` | T5.2 |
| `mappingPluginsCallable.ts` | Recebe `tenantId` mas não chama `requireTenantAccess` | T5.3 |

**Callables NÃO AUDITADAS (verificar em T6):**
- `cleanupExpiredData.ts` — possivelmente scheduled (não-callable), sem `request.auth`
- `externalDataQualityCallable.ts` — verificar se acessa dados de tenant
- `processPollingTask.ts` — provavelmente chamada interna por Cloud Tasks (sem auth de usuário)
- `createUserSecurely.ts` — cria usuário; sem acesso a dados de tenant diretamente
- `fiscalRuleVersionCallable.ts` — admin-only, operações de regras globais; verificar se acessa Firestore de tenant específico

---

### Fix T5.1: `saveCredentialsSecurely.ts`

Após as validações de input (após linha ~46, antes do console.log de linha ~55):

```typescript
import { requireTenantAccess } from '../services/tenantAccess';  // adicionar import

// Após validações de input:
await requireTenantAccess(tenantId, request.auth);

// Em seguida o código existente:
console.log(`💾 Salvando credenciais Avalara para tenant ${tenantId} (${environment})`);
```

---

### Fix T5.2: `processXMLDirect.ts`

Linha ~34, dentro do `try { ... }` block:

```typescript
// ANTES:
if (!request.auth) {
  throw new Error('Usuário não autenticado');
}

// DEPOIS:
if (!request.auth) {
  throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
}
```

O `requireTenantAccess` já existe na linha ~62 — não duplicar.

---

### Fix T5.3: `mappingPluginsCallable.ts`

Após a validação de inputs (após linha ~66, antes de criar o `MappingContext`):

```typescript
import { requireTenantAccess } from '../services/tenantAccess';  // adicionar import

// Após validação de inputs:
await requireTenantAccess(tenantId, request.auth);

// Em seguida o código existente:
const context: MappingContext = { ... };
```

---

### Constraints de Segurança — NUNCA Fazer

- ❌ `clientSecret` no Firestore — apenas no Google Secret Manager
- ❌ Logar `clientSecret` ou tokens de acesso no console
- ❌ Acessar dados de tenant sem chamar `requireTenantAccess()` primeiro
- ❌ Construir paths Firestore manualmente — usar `tenantCollection()` / `tenantDoc()`
- ❌ Erros em callables como `throw new Error(...)` — sempre usar `throw new functions.https.HttpsError(...)`

---

### Funções já Implementadas em `authService.ts` (não reimplementar)

```typescript
// Importar de '../services/authService':
getUserProfile(uid: string): Promise<UserProfile>
getClientsByIds(clientIds: string[]): Promise<Client[]>
getClientsByGroups(groupIds: string[]): Promise<Client[]>  // resolve grupo → clientIds → Client[]
listAllClients(): Promise<Client[]>  // cache 5 min em memória
// refreshUserAllowedClients NÃO é exportada — não usar diretamente
```

---

### Padrões da Story 1.2 a Preservar

- `AdminRoute` existe em `AppContent.tsx` — MODIFICAR (remover toast), não recriar
- `showToast` via `useUI()` — usado em componentes; em `AppProvider` usar `setState` direto para o toast
- Session expiry pattern (`isAuthenticatedRef`) em `AppProvider.tsx` — **NÃO alterar**
- `logout()` action chama `logoutUser().catch(() => {})` — **NÃO alterar** (fix da Story 1.2)
- Design tokens via `var(--color-*)` — manter em qualquer elemento CSS novo

---

## Dev Agent Record

### Debug Log

- T4.1: Removidos `useRef`, `useEffect` e `showToast` do `AdminRoute`. Verificado que `useRef` não era usado em outro lugar em `AppContent.tsx` → removido do import. `useUI` ainda usado pelo `AppContent` function (não pelo `AdminRoute`) → mantido.
- T6.1 — Resultado da auditoria das callables não verificadas previamente:
  - `cleanupExpiredData.ts` — `onRequest` (não callable), acionado por Cloud Scheduler com OIDC. Sem `request.auth` de usuário. **ISENTO** — função interna/agendada.
  - `processPollingTask.ts` — `onRequest` (não callable), acionado por Cloud Tasks. Sem `request.auth` de usuário. Usa `tenantCollection()` corretamente. **ISENTO** — função interna.
  - `createUserSecurely.ts` — callable, admin-only, acessa `/users/{uid}` (não dados de tenant). **ISENTO** de `requireTenantAccess` — coleção de usuários, não tenant.
  - `externalDataQualityCallable.ts` — callable, has `request.auth`, recebe `tenantId` mas acessa apenas arquivos locais (Excel em disco), não Firestore de tenant. `tenantId` usado apenas em `AuditLogger`. **ISENTO** — sem acesso a dados Firestore de tenant.
  - `fiscalRuleVersionCallable.ts` — callable, 7 funções, **3 SEM admin-check** (`listFiscalRuleVersions`, `recordRuleApplication`, `getFiscalRuleStats`) que acessam dados de tenant via `FiscalRuleVersionManager`. **CORRIGIDO**: adicionado `requireTenantAccess` em todas as 7 funções + import.

### Completion Notes List

- T1: Dois redirects em `AppContent.tsx` corrigidos: `/login` (usuário já autenticado) e pós-login agora apontam para `/dashboard`
- T2: Lógica de carregamento de clientes em `AppProvider.tsx` refatorada para respeitar a hierarquia `admin → allowedClientIds → grupos → clientIds → vazio`. Adicionado `getClientsByGroups` ao import. Auto-seleção do primeiro tenant implementada (`selectedId: clients[0].id`)
- T3: Guard adicionado em `selectClient` — verifica presença em `clients.list` antes de selecionar; toast via `setState` direto (sem dependência circular); dep array do `useCallback` atualizado para `[state.clients.list]`
- T4: `AdminRoute` removeu `useEffect + toastShownRef + showToast` (AC6: redirect silencioso). `/settings` migrado de `PrivateRoute` para `AdminRoute`. `useRef` removido do import (não mais usado)
- T5: `saveCredentialsSecurely.ts` + `mappingPluginsCallable.ts` + `processXMLDirect.ts` corrigidos: `requireTenantAccess` adicionado / `HttpsError` correto no lugar de `Error` puro
- T6: Auditoria completa das 5 callables pendentes; `fiscalRuleVersionCallable.ts` corrigida com `requireTenantAccess` em todas as 7 funções (3 delas sem admin-check eram risco alto)
- TypeScript: `npx tsc --noEmit` limpo em hosting e functions (zero erros)

### File List

- `hosting/src/AppContent.tsx` — modificado (T1.1, T1.2, T4.1, T4.2, T4.3)
- `hosting/src/context/AppProvider.tsx` — modificado (T2.1, T2.2, T3.1, T3.2)
- `functions/src/callables/saveCredentialsSecurely.ts` — modificado (T5.1)
- `functions/src/callables/processXMLDirect.ts` — modificado (T5.2)
- `functions/src/callables/mappingPluginsCallable.ts` — modificado (T5.3)
- `functions/src/callables/fiscalRuleVersionCallable.ts` — modificado (T6.2)

## Change Log

| Data | Versão | Descrição | Autor |
|---|---|---|---|
| 2026-06-09 | 0.1 | Story criada pelo bmad-create-story | claude-sonnet-4-6 |
| 2026-06-09 | 1.0 | Implementação completa da Story 1.3 — autenticação e controle de acesso multi-tenant | claude-sonnet-4-6 |
