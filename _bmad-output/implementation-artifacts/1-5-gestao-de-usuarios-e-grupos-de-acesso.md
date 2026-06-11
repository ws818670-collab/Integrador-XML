---
baseline_commit: 20e5a421934e916edcf56605401b7d6151de1da3
---

# Story 1.5: Gestão de Usuários e Grupos de Acesso

Status: done

## Story

As an admin,
I want to create users, organize them into access groups, and control which tenants each user can access,
so that each operator sees only the data of their authorized clients.

## Acceptance Criteria

1. When the `/admin?tab=users` page loads, the admin sees the full list of users (name, email, linked tenants, groups) with skeleton rows during loading.
2. Clicking "Novo Usuário" and filling in name, email, and password creates the user via the `createUserSecurely` callable and shows a success toast.
3. Selecting a user and linking them to a tenant calls `linkUserToClients` with the updated `allowedClientIds` and logs the access change via `AuditLogger.log`.
4. Creating a group and adding tenants to it, then assigning a user to that group, gives the user inherited access to all tenants in the group via the `groupIds` field.
5. Unlinking a user from a tenant removes access immediately without requiring the affected user to re-login.
6. Every user administrative action (create, link, unlink, group changes) calls `AuditLogger.log` with `action`, `userId` (performer), `details.before`, `details.after`, and `request`.

## Tasks / Subtasks

- [x] T1 — Fix cold-start bugs in existing callables (AC: 2, 3, 6)
  - [x] T1.1 — In `createUserSecurely.ts`: replace `const db = admin.firestore()` and `const auth = admin.auth()` at module level with lazy getters `const getDb = () => admin.firestore()` and `const getAuth = () => admin.auth()`. Update all usages (`db.` → `getDb().`, `auth.` → `getAuth().`)
  - [x] T1.2 — In `linkUserToClientsCallable.ts`: replace `const db = admin.firestore()` with `const getDb = () => admin.firestore()`. Update all `db.` usages.
  - [x] T1.3 — In `linkUserToClientsCallable.ts`: after the `userRef.update(...)` call, add `AuditLogger.log('update-user-access', request.auth.uid, { before: { clientIds: userDoc.data()?.clientIds }, after: { clientIds: uniqueClientIds } }, request)` — save before-state before the update.

- [x] T2 — Implement users tab in `AdminPage.tsx` (AC: 1, 2, 3, 4, 5)
  - [x] T2.1 — Add state: `users: UserProfile[]`, `isLoadingUsers: boolean`, `showUserCreateForm: boolean`, `userCreateForm: { name, email, password }`, `isCreatingUser: boolean` at top of component alongside existing tenant state.
  - [x] T2.2 — Add a `useEffect` to load users via `listAllUsers()` when `currentTab === 'users'` (do NOT load on every render — condition on tab). Use cancellation pattern identical to the tenant `useEffect`. Pass `[currentTab, showToast]` in deps.
  - [x] T2.3 — Implement `handleCreateUser` async handler: capture form values before await, call `createUser(name, email, password, 'user')`, show toast with result, optimistically add user to list, reset form.
  - [x] T2.4 — Implement `handleLinkTenant(userId, tenantId)` and `handleUnlinkTenant(userId, tenantId)` handlers using `linkClientToUser` and `unlinkClientFromUser` from `authService`. Show toast on success/error. Update local `users` state optimistically.
  - [x] T2.5 — Replace the `renderUsersTab()` placeholder with a real implementation: user list with skeleton (5 rows) during load, "+ Novo Usuário" button, inline create form, per-user expand panel to manage tenant links (show tenant checkboxes from existing `tenants` state). Use inline styles consistent with `renderTenantsTab()`.
  - [x] T2.6 — Integrate `GroupsManagement` component into the users tab (below the user list section) by passing `users` and `tenants` as props (cast `Client[]` to the shape `GroupsManagement` expects — same fields). Pass `onRefresh` to reload users after group changes.
  - [x] T2.7 — Add `listAllUsers` and `createUser` imports to AdminPage.tsx (already in authService, just need to import). Also import `linkClientToUser`, `unlinkClientFromUser`, `UserProfile` type.

- [x] T3 — Update `authService.ts` frontend wrapper (AC: 2)
  - [x] T3.1 — Verify `createUser()` in `authService.ts` (line ~257) passes `password` correctly to `createUserSecurely` callable. Confirmed — no change needed.

- [x] T4 — Sprint status + story file update
  - [x] T4.1 — After implementation is complete, update `sprint-status.yaml`: `1-5-gestao-de-usuarios-e-grupos-de-acesso` → `review`

## Dev Notes

### Critical: Existing Code — Do NOT Reinvent

**Backend callables already exist and are exported from `index.ts`:**

| Epic callable name | Actual callable file | Exported as |
|---|---|---|
| `createUser` | `functions/src/callables/createUserSecurely.ts` | `createUserSecurely` |
| `updateUserAccess` | `functions/src/callables/linkUserToClientsCallable.ts` | `linkUserToClients` |

Do NOT create new callables for these — fix and augment the existing ones.

**Frontend service functions already exist in `hosting/src/services/authService.ts`:**
- `createUser(email, password, name, role?, clientIds?)` — calls `createUserSecurely`
- `listAllUsers()` — reads Firestore `users` collection
- `linkClientToUser(userId, clientId)` — adds one client to user's `allowedClientIds`
- `unlinkClientFromUser(userId, clientId)` — removes one client
- `listAllGroups()`, `createGroup()`, `updateGroup()`, `deleteGroup()`
- `addUserToGroup(userId, groupId)`, `removeUserFromGroup(userId, groupId)`
- `addClientToGroup(clientId, groupId)`, `removeClientFromGroup(clientId, groupId)`

**Frontend components already exist — reuse them:**
- `hosting/src/components/GroupsManagement.tsx` — full group CRUD, composable props: `{ users: UserProfile[], clients: Client[], onRefresh?: () => void }`. Integrate this into the users tab.
- `hosting/src/components/AdminUserManagement.tsx` — **do NOT integrate**: uses old prop API (`onLogout`, `onNavigateToSystem`) incompatible with the current AdminPage routing. Its logic has been superseded by the service functions — use those directly.

### Cold-Start Bug Pattern (from Story 1.4 learnings)

Both existing callables have the same cold-start bug fixed in `updateTenant.ts` during story 1.4:

```typescript
// WRONG — runs before admin.initializeApp():
const db = admin.firestore();

// CORRECT — lazy getter:
const getDb = () => admin.firestore();
```

Apply same fix to `createUserSecurely.ts` (has both `db` and `auth` at module level) and `linkUserToClientsCallable.ts` (has `db` at module level).

### AuditLogger Signature

```typescript
// Existing method — use this:
AuditLogger.log(
  action: string,           // e.g. 'update-user-access'
  userId: string,           // UID of the admin performing the action
  details: { before?: any, after?: any, [key: string]: any },
  request?: any,            // Cloud Function request object
  tenantId?: string,        // omit for user-scope operations
  environment?: 'sandbox' | 'production'
)
```

For `linkUserToClientsCallable.ts`: capture `before` state from `userDoc.data()` BEFORE calling `userRef.update()`, then log after update with `{ before: { clientIds: previousIds }, after: { clientIds: uniqueClientIds } }`.

No `logAdminAction()` method exists — the epic references it but the actual class only has `log()` and specific helpers like `logUserCreated()`. Use `AuditLogger.log('update-user-access', ...)`.

### AdminPage.tsx Integration Pattern

The users tab lives in `renderUsersTab()` at [hosting/src/pages/AdminPage.tsx:358](hosting/src/pages/AdminPage.tsx#L358) — currently a placeholder.

The component already has:
- `tenants: Client[]` state loaded in the tenants effect — **reuse this** for the tenant-link UI (no need to re-fetch tenants when on users tab)
- `isLoadingTenants` state
- `showToast` from `useUI()` context
- `SkeletonLoader` component imported
- Inline styles pattern via `primaryBtn()`, `cancelBtn`, `inputStyle` helpers defined at top

Load users only when `currentTab === 'users'`, following the same cancellation pattern as the existing tenants `useEffect`:
```typescript
useEffect(() => {
  if (currentTab !== 'users') return;
  let cancelled = false;
  async function load() { ... }
  load();
  return () => { cancelled = true; };
}, [currentTab, showToast]);
```

For the user-tenant linking UI: display a list of tenants (from existing `tenants` state) with checkboxes per user, reflecting `user.allowedClientIds`. Call `linkClientToUser` / `unlinkClientFromUser` on toggle.

### GroupsManagement Integration

`GroupsManagement` expects `Client[]` but the `Client` type in `auth.ts` matches what `listAllClients()` returns. The `tenants` state in AdminPage is `Client[]`, so pass it directly:

```tsx
<GroupsManagement
  users={users}
  clients={tenants}   // same Client[] shape
  onRefresh={() => { /* reload users */ }}
/>
```

Note: `GroupsManagement.tsx` uses CSS class names from `hosting/src/styles/groups-management.css` — this is acceptable for now (CSS files exist). Do NOT rewrite it to inline styles.

### Firestore Schema (users collection)

```
/users/{uid}
  email: string
  name: string
  role: 'admin' | 'user'
  groupIds: string[]          // group memberships
  clientIds: string[]         // direct client access (legacy field, keep synced)
  allowedClientIds: string[]  // effective access = clientIds + group clients
  createdAt: Timestamp
  updatedAt: Timestamp
```

Both `clientIds` and `allowedClientIds` must be updated together when linking/unlinking — the existing `linkUserToClients` callable already does this (sets both fields simultaneously).

### Types

```typescript
// From hosting/src/types/auth.ts
interface UserProfile {
  uid: string; email: string; name: string; role: UserRole;
  groupIds: string[]; clientIds: string[]; allowedClientIds?: string[];
  createdAt: Date; updatedAt: Date;
}
interface Group {
  id: string; name: string; description?: string;
  clientIds: string[]; userIds: string[];
  createdBy: string; createdAt: Date; updatedAt: Date;
}
```

### No New Callables or Services Needed

The architecture file lists `createUser.ts` and `updateUserAccess.ts` as callables to create, but these are the same as the existing `createUserSecurely.ts` and `linkUserToClientsCallable.ts` under different names. Do NOT create new callables — fix the existing ones.

### Project Structure Notes

- New callable files: none (fix existing)
- Modified files:
  - `functions/src/callables/createUserSecurely.ts` — lazy getters for `db` and `auth`
  - `functions/src/callables/linkUserToClientsCallable.ts` — lazy getter + AuditLogger
  - `hosting/src/pages/AdminPage.tsx` — replace `renderUsersTab()` placeholder, add user state/handlers, import `GroupsManagement`
- No new files needed unless `GroupsManagement` import is missing from `AdminPage.tsx`

### Testing

No automated tests — validate manually via emulator (`npm run serve` in functions). After implementing:
1. Navigate to `/admin?tab=users`
2. Create a user — verify Firebase Auth + Firestore document created
3. Link user to tenant — verify `allowedClientIds` updated + audit log entry in `audit_logs` collection
4. Create a group, add tenant, add user — verify user's `groupIds` updated
5. Unlink tenant from user — verify immediate access removal in `allowedClientIds`

### References

- Existing callables: [functions/src/callables/createUserSecurely.ts](functions/src/callables/createUserSecurely.ts), [functions/src/callables/linkUserToClientsCallable.ts](functions/src/callables/linkUserToClientsCallable.ts)
- AuditLogger: [functions/src/services/auditLogger.ts](functions/src/services/auditLogger.ts)
- AuthService (frontend): [hosting/src/services/authService.ts](hosting/src/services/authService.ts)
- Types: [hosting/src/types/auth.ts](hosting/src/types/auth.ts)
- AdminPage (users tab placeholder at line 358): [hosting/src/pages/AdminPage.tsx](hosting/src/pages/AdminPage.tsx)
- GroupsManagement component: [hosting/src/components/GroupsManagement.tsx](hosting/src/components/GroupsManagement.tsx)
- Cold-start fix pattern: [functions/src/callables/updateTenant.ts](functions/src/callables/updateTenant.ts) (story 1.4)
- Project context: [_bmad-output/project-context.md](_bmad-output/project-context.md)

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- T1.1: `replace_all` de `auth.` substituiu `request.auth.` → corrigido com segunda passagem `request.getAuth().` → `request.auth.`

### Completion Notes List

- T1: Corrigidos cold-start bugs em `createUserSecurely.ts` (lazy getters `getDb`/`getAuth`) e `linkUserToClientsCallable.ts` (lazy getter `getDb`). Ambos compilavam com `const db/auth = admin.xxx()` no nível do módulo antes da `initializeApp()`.
- T1.3: `AuditLogger.log('update-user-access', ...)` adicionado a `linkUserToClientsCallable.ts` com campos `before` (clientIds anteriores) e `after` (clientIds novos) + `targetUserId`.
- T2: `renderUsersTab()` implementado com: carregamento condicional por tab, skeleton rows, formulário inline de criação, painel expand por usuário com checkboxes de tenant (link/unlink otimístico), seção de Grupos via `GroupsManagement`.
- T3.1: `createUser()` em `authService.ts` já passa `email`, `password`, `name`, `role` para `createUserSecurely` — confirmado sem alteração.
- TypeScript compilou limpo em functions e hosting após todas as alterações.
- Review Patches: Callable corrigido para calcular `allowedClientIds` como união de clientIds diretos + clientIds de grupos; frontend recarrega usuário do Firestore após link/unlink (estado local preciso); `logGroupAudit` adicionado a todas as operações de grupo (AC6 ✅); proteção double-click via `linkingKeys`; row do usuário exibe nomes de tenants e grupos (AC1 ✅).

### File List

- `functions/src/callables/createUserSecurely.ts` — lazy getters para `db` e `auth`
- `functions/src/callables/linkUserToClientsCallable.ts` — lazy getter para `db`, import AuditLogger, audit log em update-user-access, allowedClientIds calculado como união com grupos
- `hosting/src/pages/AdminPage.tsx` — users tab completa: estado, effects, handlers, renderUsersTab, integração GroupsManagement; grupos/tenants carregados juntos; nomes exibidos no row; proteção double-click; reload do usuário após link/unlink
- `hosting/src/services/authService.ts` — import addDoc, helper logGroupAudit, audit logging em createGroup/deleteGroup/addUserToGroup/removeUserFromGroup/addClientToGroup/removeClientFromGroup

### Review Findings

- [x] [Review][Decision] Frontend usa `linkClientToUser`/`unlinkClientFromUser` direto → RESOLVIDO opção B: frontend chamará o callable `linkUserToClients`; callable será corrigido para incluir `refreshUserAllowedClients` após update
- [x] [Review][Decision] `users.filter(u => u.role !== 'admin')` → RESOLVIDO opção A: intencional, admins têm acesso irrestrito — adicionar comentário explicativo
- [x] [Review][Patch] `linkUserToClients` callable: `allowedClientIds: uniqueClientIds` apaga acesso derivado de grupos — deveria ser a união de clientIds diretos + todos os clientIds dos grupos do usuário [functions/src/callables/linkUserToClientsCallable.ts:83-87]
- [x] [Review][Patch] Atualização otimista de `handleLinkTenant`/`handleUnlinkTenant` espelha só `clientIds`, mas `allowedClientIds` real inclui tenants via grupos — estado local diverge do Firestore após a operação. Solução: recarregar o usuário afetado após cada link/unlink em vez de calcular localmente [hosting/src/pages/AdminPage.tsx:392-432]
- [x] [Review][Patch] AC6 FAIL: operações de grupo (`createGroup`, `addUserToGroup`, `addClientToGroup`, etc.) são Firestore-diretas sem nenhum `AuditLogger.log` — viola AC6 que exige log de toda ação administrativa. Requer callable de auditoria ou logging nas funções de grupo existentes [hosting/src/services/authService.ts + hosting/src/components/GroupsManagement.tsx]
- [x] [Review][Patch] Sem proteção contra double-click em "Vincular"/"Remover" — sem estado de loading/disabled, dois cliques rápidos disparam duas chamadas concorrentes para o mesmo user+tenant [hosting/src/pages/AdminPage.tsx:914-926]
- [x] [Review][Patch] AC1 PARTIAL: lista de usuários exibe contagem de tenants/grupos (`{user.clientIds.length} tenant(s)`) mas não os nomes; spec diz "linked tenants, groups" (implica nomes visíveis) [hosting/src/pages/AdminPage.tsx:827-829]
- [x] [Review][Defer] `formatDate` com Firestore Timestamp produz "Invalid Date" — `listAllClients` já converte via `.toDate()`, mas se algum documento antigo vier sem conversão o display quebra — deferred, pre-existing
- [x] [Review][Defer] `onRefresh` inline arrow recriada a cada render — `GroupsManagement` não usa em dep array hoje, sem impacto atual — deferred, pre-existing
- [x] [Review][Defer] `AuditLogger.log` await após Firestore update comprometido — `AuditLogger` já tem try/catch interno; baixo risco hoje — deferred, pre-existing
- [x] [Review][Defer] Tab routing re-aciona fetch de usuários a cada navegação back/forward — comportamento correto com cleanup, performance concern não-crítico — deferred, pre-existing
- [x] [Review][Defer] Tenant otimista em `handleCreateTenant` sem `enabledModels` — campo opcional, sem impacto visível — deferred, pre-existing

## Change Log

| Data | Versão | Descrição | Autor |
|---|---|---|---|
| 2026-06-09 | 1.0 | Implementação completa (T1+T2+T3+T4) — cold-start fixes, audit log, users tab com grupos | claude-sonnet-4-6 |
| 2026-06-10 | 1.1 | Review patches — allowedClientIds corrigido (callable+Firestore direto), logGroupAudit (AC6), proteção double-click, reload pós-link/unlink, exibição de nomes (AC1) | claude-sonnet-4-6 |
