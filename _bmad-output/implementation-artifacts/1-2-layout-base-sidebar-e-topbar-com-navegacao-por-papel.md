---
baseline_commit: 20e5a421934e916edcf56605401b7d6151de1da3
---

# História 1.2: Layout Base — Sidebar e Topbar com Navegação por Papel

Status: review

## História

Como operador ou admin,
Quero que o layout da aplicação mostre sempre meu contexto de tenant e ambiente ativos,
Para que eu nunca opere acidentalmente no tenant ou ambiente errado.

## Critérios de Aceite

**AC1 — Sidebar operator:**
**Dado** que estou logado como operador
**Quando** visualizo a sidebar
**Então** vejo apenas: seção MENU com Dashboard, Upload XML e Logs — sem seções ADMINISTRAÇÃO ou CONFIGURAÇÕES

**AC2 — Sidebar admin:**
**Dado** que estou logado como admin
**Quando** visualizo a sidebar
**Então** vejo: MENU (Dashboard, Upload XML, Logs) + seção ADMINISTRAÇÃO (Tenants, Usuários) + seção CONFIGURAÇÕES (Credenciais, Regras Fiscais, Tax Codes, Retenção)

**AC3 — Topbar com contexto:**
**Dado** que estou na topbar
**Quando** a página carrega
**Então** vejo: badge de ambiente (SANDBOX em verde `#10B981` / PRODUÇÃO em vermelho `#EF4444`), toggle de tema dark/light, nome do usuário e avatar

**AC4 — Seletor de tenant (multi-tenant):**
**Dado** que tenho acesso a mais de um tenant
**Quando** visualizo a topbar
**Então** um dropdown de seleção de tenant está visível; ao clicar, meus tenants acessíveis são listados com o ativo marcado com checkmark

**AC5 — Troca de tenant:**
**Dado** que mudo de tenant no dropdown
**Quando** seleciono um tenant diferente
**Então** o estado global da aplicação é recarregado para o novo tenant sem logout ou reload de página

**AC6 — Faixa vermelha em produção:**
**Dado** que o ambiente de produção está ativo
**Quando** visualizo a sidebar
**Então** uma faixa vermelha sutil aparece no topo da sidebar como reforço passivo de contexto

**AC7 — Item ativo na sidebar:**
**Dado** que o item de navegação da rota atual está ativo
**Quando** ele é renderizado na sidebar
**Então** usa background `primary-subtle` (`#1E3A5F` no dark, `#EFF6FF` no light) e texto na cor `primary` (`#3B82F6`)

**AC8 — Skeleton em loading:**
**Dado** que uma lista ou tabela está carregando dados
**Quando** a requisição está em andamento
**Então** são exibidos skeleton rows (3–5 linhas) correspondendo ao layout da tabela esperada — sem spinner genérico no centro da tela

**AC9 — Empty state:**
**Dado** que uma lista está vazia
**Quando** ela é renderizada
**Então** uma mensagem contextual em português é exibida com botão de ação primária quando aplicável (ex: "Fazer primeiro upload")

**AC10 — Sessão expirada:**
**Dado** que minha sessão Firebase expira
**Quando** tento interagir com a aplicação
**Então** um toast com `aria-live="polite"` exibe: "Sua sessão expirou. Fazendo login novamente."
**E** sou redirecionado para `/login` com a URL de retorno preservada como parâmetro

**AC11 — Acesso negado:**
**Dado** que sou operador e navego para qualquer rota restrita a admin
**Quando** a rota é acessada
**Então** sou silenciosamente redirecionado para o Dashboard com toast: "Você não tem acesso a esta página."

## Tarefas / Subtarefas

- [x] **T1 — Reescrever `NavBar.tsx` com sidebar role-based** (AC1, AC2, AC6, AC7)
  - [x] T1.1 — Seção MENU para todos: Dashboard (`/dashboard`), Upload XML (`/`), Logs (`/logs`) com ícones SVG inline
  - [x] T1.2 — Seção ADMINISTRAÇÃO (somente `userProfile?.role === 'admin'`): Tenants (`/admin`), Usuários (`/admin?tab=users`)
  - [x] T1.3 — Seção CONFIGURAÇÕES (somente admin): Credenciais, Regras Fiscais, Tax Codes, Retenção — todas via `/settings` com `?tab=credentials` etc. (SettingsPage já existe)
  - [x] T1.4 — Item ativo: detectar via `useLocation()` → classe `active` → CSS usa `var(--color-primary-subtle)` bg + `var(--color-primary)` text
  - [x] T1.5 — Faixa produção: `environment === 'production'` → adicionar classe `production` ao `.left-nav-rail` → CSS adiciona `border-top: 3px solid var(--color-env-production-border)`
  - [x] T1.6 — Remover env selector do NavBar (vai para Topbar); manter collapse (localStorage `left-nav-collapsed`) e footer com avatar + sair
  - [x] T1.7 — Seções colapsadas: mostrar apenas ícone (sem texto de seção) — via CSS `.left-nav-rail.collapsed .left-nav-section-label { display: none }`

- [x] **T2 — Criar `Topbar.tsx`** (AC3, AC4, AC5)
  - [x] T2.1 — Estrutura: `<header>` com classes de topbar, flex layout com itens da esquerda/direita
  - [x] T2.2 — Tenant selector: renderizar `<select>` somente se `clients.list.length > 1`; valor ativo com `✓`; `onChange` chama `selectClient()`
  - [x] T2.3 — Env badge: badge clicável com `aria-label="Ambiente: produção"` / `aria-label="Ambiente: sandbox"` — usa `var(--color-env-sandbox)` / `var(--color-env-production)` do CSS; confirm dialog para troca para produção
  - [x] T2.4 — Theme toggle: botões dark/light/system que chamam `setTheme()` de `usePreferences()` — versão compacta inline na topbar
  - [x] T2.5 — Avatar: círculo com inicial do email + nome do usuário de `useAuth()`
  - [x] T2.6 — Criação do arquivo CSS em `hosting/src/styles/topbar.css` com tokens `var(--color-*)`; importado em `App.tsx`

- [x] **T3 — Sistema de Toast** (AC10, AC11)
  - [x] T3.1 — Adicionado ao `GlobalAppState.ui`: campo `toast: { message: string; type: 'info' | 'success' | 'warning' | 'error' } | null`
  - [x] T3.2 — Adicionado ao `AppContextType.actions`: `showToast` e `clearToast`
  - [x] T3.3 — Implementado no `AppProvider.tsx`: actions `showToast` e `clearToast` com `useCallback`
  - [x] T3.4 — Exposto via `useUI()` em `useAppHooks.ts`: `toast`, `showToast`, `clearToast`
  - [x] T3.5 — `Toast.tsx` criado: `aria-live="polite"`, auto-dismiss 4s, botão ✕; position fixed; tokens `--color-status-*`
  - [x] T3.6 — CSS de toast em `hosting/src/styles/toast.css`, importado em `App.tsx`

- [x] **T4 — Atualizar `AppLayout.tsx`** (AC3, AC10)
  - [x] T4.1 — Substituído `<header className="app-header-slim">` por `<Topbar />`
  - [x] T4.2 — `<Toast />` renderizado ao lado de `ExecutionDetailsDrawer`
  - [x] T4.3 — Sessão expirada: `isAuthenticatedRef` em AppProvider; `onAuthStateChanged` seta `sessionExpired: true` quando user=null e ref=true; AppContent detecta e redireciona com `returnUrl` em sessionStorage
  - [x] T4.4 — Preservados: `brand-intro-overlay`, `cinematic-shell`, `ExecutionDetailsDrawer`, `app-container-with-sidebar`

- [x] **T5 — Admin routes e `AdminRoute` guard em `AppContent.tsx`** (AC11)
  - [x] T5.1 — `AdminRoute` criado: verifica `userProfile?.role === 'admin'`; se não → toast + `<Navigate to="/dashboard" replace />`
  - [x] T5.2 — Rota `/admin` adicionada → `<AdminRoute>` → `AdminPage` (lazy loaded)
  - [x] T5.3 — Settings tabs: SettingsPage já existe em `/settings`, NavBar aponta para `?tab=*` params — SettingsPage é responsável pelo tab routing interno
  - [x] T5.4 — Catch-all atualizado: `*` → `isAuthenticated ? '/dashboard' : '/login'`

- [x] **T6 — Migrar `sidebar.css` para design tokens** (AC6, AC7)
  - [x] T6.1 — `.left-nav-rail { background: var(--color-background-raised) }`
  - [x] T6.2 — `.left-nav-link.active` usa tokens `primary-subtle` / `primary` / border `primary`
  - [x] T6.3 — Adicionado `.left-nav-rail.production { border-top: 3px solid var(--color-env-production-border) }`
  - [x] T6.4 — `.left-nav-brand { color: var(--color-foreground) }`, `.left-nav-control-group label { color: var(--color-foreground-muted) }`
  - [x] T6.5 — `.left-nav-logout { border-color: var(--color-status-failed); color: var(--color-status-failed) }` — removido `#dc2626`
  - [x] T6.6 — `.app-header-slim` mantido no CSS (código legado, inofensivo), não mais utilizado pelo AppLayout

## Dev Notes

### Estado atual dos arquivos a modificar

#### `hosting/src/components/NavBar.tsx` (REESCREVER)
O `NavBar.tsx` atual é o componente de navegação lateral esquerda (`.left-nav-rail`). Ele:
- Tem rotas: Home (`/`), Dashboard (`/dashboard`), Integration (`/?view=integration`), Logs (`/logs`), Settings (`/settings`)
- **NÃO tem seções separadas por papel** — mostra tudo para qualquer usuário
- Tem select de cliente (`clients.list`, `selectedClientId`, `selectClient`)
- Tem select de ambiente (`environment`, `setCredentials`) — MOVER para Topbar
- Tem collapse com persistência em `localStorage('left-nav-collapsed')`
- Usa `NavIcon` helper interno com SVG paths — PRESERVAR este padrão
- `useAuth()`, `useClients()`, `useCredentials()` são os hooks consumidos

**O que PRESERVAR no rewrite:**
- Lógica de collapse + localStorage
- SVG icons inline via `NavIcon` helper
- Footer com usuário e logout
- `useNavigate()` + `useLocation()` para routing/active state

**O que MUDAR:**
- Estrutura de itens: adicionar seções MENU, ADMINISTRAÇÃO, CONFIGURAÇÕES
- Active state: atualmente `.left-nav-link.active` usa cor hardcoded → migrar para tokens
- Remover env selector (mover para Topbar)
- Adicionar lógica de papel (`userProfile?.role === 'admin'`)
- Adicionar classe `production` quando `environment === 'production'`

#### `hosting/src/components/Sidebar.tsx` (NÃO TOCAR)
`Sidebar.tsx` existe mas NÃO é usado no `AppLayout.tsx` atual. O `AppLayout` importa `NavBar`, não `Sidebar`. Verificar com grep se `Sidebar` é importado em algum outro lugar antes de qualquer decisão. Para esta história, IGNORAR completamente.

#### `hosting/src/components/AppLayout.tsx` (ATUALIZAR)
Estado atual:
```tsx
<div className="cinematic-shell app-shell-with-sidebar">
  <div className="cinematic-glow cinematic-glow-left" />
  <div className="cinematic-glow cinematic-glow-right" />
  {showBrandIntro && <div className="brand-intro-overlay">...</div>}
  <NavBar />
  <div className="app-container-with-sidebar">
    <header className="app-header-slim">  {/* SUBSTITUIR por <Topbar /> */}
      <h1>{currentMeta.title}</h1>
      <p>{currentMeta.subtitle}</p>
    </header>
    <main className="route-stage app-main-with-sidebar" style={{ backgroundColor: '#f5f5f5' }}>
      {children}
    </main>
  </div>
  <ExecutionDetailsDrawer />
</div>
```

O `style={{ backgroundColor: '#f5f5f5' }}` inline na `<main>` deve ser substituído por `backgroundColor: 'var(--color-background)'` para respeitar os tokens do tema (história 1.1).

O `pageMeta` object com títulos de página pode ser removido quando `app-header-slim` for substituído pela Topbar.

#### `hosting/src/AppContent.tsx` (ATUALIZAR)
Estado atual: rotas `/, /dashboard, /logs, /settings, *`
Adicionar: `/admin` + `AdminRoute` guard
Manter: todas as rotas existentes funcionando

O `AdminPage.tsx` já existe em `hosting/src/pages/AdminPage.tsx` (arquivo modificado mas existente).

#### `hosting/src/context/AppProvider.tsx` (ATUALIZAR PONTUALMENTE)
Modificações mínimas necessárias:
1. Adicionar `toast: null` ao estado inicial de `ui`
2. Adicionar `wasLogoutRef = useRef(false)` para detectar sessão expirada vs. logout voluntário
3. Adicionar `showToast` e `clearToast` ao objeto de ações
4. Na action `logout()`: setar `wasLogoutRef.current = true` antes de chamar o signOut

**NUNCA mudar a forma de spread de estado**: sempre `setState(prev => ({ ...prev, ui: { ...prev.ui, toast: ... } }))`

#### `hosting/src/context/useAppHooks.ts` (ATUALIZAR PONTUALMENTE)
Adicionar `toast`, `showToast`, `clearToast` ao return de `useUI()`.

---

### Mapeamento de Rotas para o NavBar

| Item do Nav | Rota | Arquivo de Página |
|---|---|---|
| Dashboard | `/dashboard` | `DashboardPage.tsx` (existente) |
| Upload XML | `/` | `MainPage.tsx` (existente — tem o upload) |
| Logs | `/logs` | `LogsPage.tsx` (existente) |
| Tenants (admin) | `/admin` | `AdminPage.tsx` (existente) |
| Usuários (admin) | `/admin?tab=users` | `AdminPage.tsx` (tab routing) |
| Credenciais (admin) | `/settings?tab=credentials` | `SettingsPage.tsx` |
| Regras Fiscais (admin) | `/settings?tab=fiscal-rules` | `SettingsPage.tsx` |
| Tax Codes (admin) | `/settings?tab=tax-codes` | `SettingsPage.tsx` |
| Retenção (admin) | `/settings?tab=retention` | `SettingsPage.tsx` |

Para rotas admin que são tabs da mesma página (`AdminPage`, `SettingsPage`): o item de nav é ativo quando `location.pathname === '/admin'` (para Tenants e Usuários) ou `location.pathname === '/settings'` (para as de configuração). `location.search` pode ser usado para highlight fino, mas `pathname` basta para o AC.

---

### Sessão Expirada — Implementação Precisa

O `AppProvider.tsx` já tem `onAuthStateChangedListener`. O problema é distinguir logout voluntário (usuário clicou "Sair") de expiração de sessão (Firebase invalida token).

**Solução com `useRef`:**
```typescript
// Dentro de AppProvider, fora do useState
const wasLogoutIntentional = useRef(false);

// Action logout():
const logout = useCallback(async () => {
  wasLogoutIntentional.current = true;
  await signOut(auth);  // ou a função de logout existente
}, []);

// onAuthStateChangedListener handler:
if (!user) {
  if (!wasLogoutIntentional.current) {
    // Sessão expirada inesperadamente
    showToast('Sua sessão expirou. Fazendo login novamente.', 'warning');
    // navigate é problemático aqui (sem Router context no Provider)
    // Usar setState para flag que AppContent detecta e redireciona
  }
  wasLogoutIntentional.current = false; // reset para próximo login
  setState(prev => ({ ...prev, auth: { isAuthenticated: false, isLoading: false, userEmail: null, userProfile: null } }));
}
```

**Alternativa mais simples (recomendada):** Adicionar `sessionExpired: boolean` ao `auth` state. Setar para `true` no `onAuthStateChanged` quando user=null sem intento. Um `useEffect` no `AppContent` detecta e redireciona. Isso evita usar `navigate()` fora do Router context.

---

### Design Tokens na Sidebar

Após história 1.1, os tokens disponíveis para uso na sidebar:

| Elemento | Token |
|---|---|
| Background sidebar | `var(--color-background-raised)` (#1E293B dark, #FFFFFF light) |
| Item ativo bg | `var(--color-primary-subtle)` (#1E3A5F dark, #EFF6FF light) |
| Item ativo text | `var(--color-primary)` (#3B82F6) |
| Item ativo border | `var(--color-primary)` |
| Faixa produção (top border) | `var(--color-env-production-border)` (#7F1D1D) |
| Env badge produção | `var(--color-env-production)` (#EF4444) |
| Env badge sandbox | `var(--color-env-sandbox)` (#10B981) |
| Texto principal | `var(--color-foreground)` |
| Texto secundário | `var(--color-foreground-muted)` |
| Bordas | `var(--color-border)` |
| Logout hover bg | `var(--color-status-failed)` (#EF4444) |

A sidebar atual tem `background: #1f2937` hardcoded. No dark theme, `--color-background-raised: #1E293B` é o substituto semântico correto. No light theme será `#FFFFFF`, o que diferencia a sidebar visualmente.

---

### Topbar — Layout e Comportamento

A Topbar substitui o `<header className="app-header-slim">` dentro de `app-container-with-sidebar`. Fica no topo do CONTEÚDO, não do layout inteiro.

```
[Título da página]    [Tenant Dropdown*]  [SANDBOX/PRODUÇÃO badge]  [🌙 dark | ☀ light]  [👤 Nome]
                                                                                          (*visível se >1 tenant)
```

O env badge atual no NavBar é um `<select>`. Na Topbar, vira um badge visual com click handler:
- Clique no badge: abre `Dialog` de confirmação para trocar para produção (lógica existente em `ui.environmentSelectorOpen`)
- Usar a action `toggleEnvironmentSelector()` já existente no contexto

---

### Toast Component

O Toast deve:
- Renderizar com `position: fixed; bottom: 1.5rem; right: 1.5rem; z-index: 1000`
- Usar `aria-live="polite"` no container
- Auto-dismiss em 4s com `useEffect`; pausar em hover
- Tipos: `'info'` → `--color-primary`, `'success'` → `--color-status-confirmed`, `'warning'` → `--color-status-pending`, `'error'` → `--color-status-failed`
- Botão ✕ chama `clearToast()`
- Animação: `fadeIn` (já definida em `index.css`)

---

### Skeleton Rows (AC8)

O `SkeletonLoader.tsx` já existe. Para AC8, a exigência é que loading states usem skeleton ROWS (não spinner central). Para esta história, o dev deve:
1. Verificar que `SkeletonLoader` tem variante de lista (tipo `'list'`) com 3-5 linhas
2. Assegurar que o componente exporta um tipo que corresponde ao layout de tabela esperado
3. Os usos em páginas individuais (Logs, Tenants, etc.) são responsabilidade das histórias de cada página — esta história garante apenas que o componente está preparado

---

### Empty State (AC9)

`empty-state.css` já existe e usa os novos tokens (migrado em história 1.1). Para AC9:
- Verificar que as classes `.empty-state-container`, `.empty-state-title`, `.empty-state-description`, `.empty-state-actions` estão disponíveis
- Não é necessário criar componente React novo — pode ser JSX inline nas páginas
- Esta história documenta o padrão; as páginas implementam na própria história

---

### Verificação pós-implementação

```bash
# Confirmar que não há mais cores hardcoded nas classes .left-nav-rail e .left-nav-link.active
grep -n "#1f2937\|#eff6ff\|#1e3a8a\|#dc2626" hosting/src/styles/sidebar.css

# Confirmar que dark-theme/light-theme não existem
grep -rn "dark-theme\|light-theme" hosting/src/

# Confirmar que sidebar role-based funciona
grep -n "role.*admin\|admin.*role" hosting/src/components/NavBar.tsx

# Confirmar que Toast tem aria-live
grep -n "aria-live" hosting/src/components/Toast.tsx

# Confirmar que AdminRoute existe
grep -n "AdminRoute" hosting/src/AppContent.tsx
```

---

### Arquivos a Criar/Modificar

| Arquivo | Ação | Observação |
|---|---|---|
| `hosting/src/components/NavBar.tsx` | Reescrever | Role-based, tokens, sem env selector |
| `hosting/src/components/Topbar.tsx` | Criar | Tenant, env badge, theme toggle, avatar |
| `hosting/src/components/Toast.tsx` | Criar | `aria-live`, auto-dismiss, 4 tipos |
| `hosting/src/styles/topbar.css` | Criar | Tokens `var(--color-*)` |
| `hosting/src/styles/sidebar.css` | Atualizar | Trocar hardcoded por tokens |
| `hosting/src/context/AppProvider.tsx` | Atualizar pontualmente | Toast state, sessionExpired, wasLogoutRef |
| `hosting/src/context/useAppHooks.ts` | Atualizar pontualmente | Expor toast em useUI() |
| `hosting/src/components/AppLayout.tsx` | Atualizar | Incluir Topbar, Toast; remover `#f5f5f5` inline |
| `hosting/src/AppContent.tsx` | Atualizar | AdminRoute, /admin route |
| `hosting/src/App.tsx` | Atualizar | Import topbar.css |

**Não modificar:** `hosting/src/components/Sidebar.tsx`, `hosting/src/components/ExecutionDetailsDrawer.tsx`, `hosting/src/context/AppProvider.tsx` (exceto pontualmente), qualquer página (DashboardPage, LogsPage, SettingsPage, AdminPage, MainPage)

---

### Aprendizados da História 1.1

- `data-theme="light"` está no `<html>` — dark é o padrão via `:root`. Nunca mais usar classes `dark-theme`/`light-theme`.
- `--color-primary-subtle` muda entre temas (dark: `#1E3A5F`, light: `#EFF6FF`) — o token resolve automaticamente via `[data-theme="light"]`.
- Todos os tokens de status (`--color-status-*`) são FIXOS nos dois temas — semanticamente representam estados operacionais.
- `useTheme` e `useDensity` vivem no `AppProvider.tsx` (linha 243) — não recriar.
- `DEFAULT_PREFERENCES.theme = 'system'` → o tema do SO é aplicado no primeiro render.

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- NavBar.tsx: prop `path` removida de `NavItemProps` — estava sendo desestruturada como `_path` mas nunca usada no corpo do componente (lint TS6133)
- AppContent.tsx: `userEmail` e `userProfile` removidos do destructure de `useAuth()` — variáveis não usadas (lint TS6133)
- AppContent.tsx: `useEffect` de sessão expirada — deps adicionadas explicitamente: `[sessionExpired, isAuthenticated, location.pathname, location.search, setAuthState, showToast]`
- AdminRoute: padrão `useRef(false)` + `useEffect` adotado para evitar chamada de `showToast` durante o render (anti-pattern React)
- `usePreferences` não estava no barrel export de `context/index.ts` — adicionado
- NavBar.tsx: `path={item.path}` foi passado como prop nas seções admin/settings mas `NavItemProps` não declara `path` — removido das chamadas

### Completion Notes List

- Todas as 6 tarefas implementadas e validadas (TypeScript clean + ESLint clean nos arquivos modificados)
- `Topbar.tsx` criado do zero com: seletor de tenant condicional, badge de ambiente clicável com confirm dialog para produção, toggle de tema compacto (dark/light/system), avatar com inicial + nome
- `Toast.tsx` criado do zero com: `aria-live="polite"`, auto-dismiss 4s via `useEffect`, botão ✕, position fixed bottom-right, tokens `--color-status-*` por tipo
- `NavBar.tsx` reescrito com: seções MENU/ADMINISTRAÇÃO/CONFIGURAÇÕES, role-based (admin-only para adm+config), `checkActive()` suportando `path?tab=valor`, faixa produção via classe CSS, collapse via localStorage
- `AppProvider.tsx`: `sessionExpired` no state de auth, `isAuthenticatedRef` para detecção de expiração real vs. logout voluntário, actions `showToast`/`clearToast`
- `AppContent.tsx`: `AdminRoute` guard com `useRef` anti-pattern fix, detecção de sessão expirada com `returnUrl` em sessionStorage, rota `/admin` adicionada
- `AppLayout.tsx`: `<Topbar />` substituiu `<header className="app-header-slim">`, `<Toast />` adicionado, `backgroundColor` hardcoded migrado para token
- `sidebar.css`: 100% migrado para tokens `var(--color-*)` — zero valores hardcoded restantes

### File List

- `hosting/src/components/NavBar.tsx` — reescrito (role-based sections, tokens, production strip, checkActive)
- `hosting/src/components/Topbar.tsx` — novo (tenant selector, env badge, theme toggle, avatar)
- `hosting/src/components/Toast.tsx` — novo (aria-live, auto-dismiss, tipos por token)
- `hosting/src/components/AppLayout.tsx` — modificado (Topbar, Toast, token migration)
- `hosting/src/context/AppProvider.tsx` — modificado (sessionExpired, isAuthenticatedRef, showToast, clearToast)
- `hosting/src/context/useAppHooks.ts` — modificado (sessionExpired, toast, showToast, clearToast expostos)
- `hosting/src/context/index.ts` — modificado (usePreferences adicionado ao barrel export)
- `hosting/src/AppContent.tsx` — modificado (AdminRoute, session expiry, rota /admin, returnUrl)
- `hosting/src/App.tsx` — modificado (imports topbar.css, toast.css)
- `hosting/src/styles/topbar.css` — novo (layout topbar, env badges, theme toggle, avatar)
- `hosting/src/styles/toast.css` — novo (position fixed, tipos info/success/warning/error)
- `hosting/src/styles/sidebar.css` — modificado (todos os hardcoded migrados para var(--color-*))

## Change Log

| Data       | Versão | Descrição                                                  | Autor                |
|------------|--------|------------------------------------------------------------|----------------------|
| 2026-06-09 | 1.0    | Implementação completa da Story 1.2 — layout base sidebar/topbar | claude-sonnet-4-6 |
