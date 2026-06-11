---
baseline_commit: 26757e6870786816aed03cc24f79c3b56efc1c9c
---

# Story 2.2: Interface Admin de Credenciais por Tenant e Ambiente

Status: done

## Story

As an admin,
I want to manage Avalara credentials per tenant through the settings UI with separate sandbox and production tabs,
So that I can configure integrations for any tenant without direct backend access, with a secure and clear UX.

## Acceptance Criteria

1. When the credentials tab loads, two tabs are displayed: "Sandbox" and "Produção" — each showing credentials independently for the active tenant.
2. The `clientId` field is displayed as a readable text input; the `clientSecret` field is always rendered as `type="password"` with `autoComplete="new-password"` — it is NEVER pre-populated from the backend (write-only). When credentials already exist (`hasSecret=true`), the `clientSecret` placeholder shows "••••••••" to indicate a secret is stored.
3. When the admin fills in `clientId` + `clientSecret` and clicks Save, a success toast "Credenciais salvas com sucesso" is shown via `showToast()` from `useUI()`.
4. Save and delete operations for sandbox and production are completely independent — an error on one environment does not affect the other, and error toasts identify the environment explicitly.
5. When the admin clicks "Excluir Credenciais" for an environment, an inline confirmation panel appears (not `window.confirm`) showing the tenant name and environment, with a "Confirmar exclusão" button styled with `var(--color-status-rejected)` and a "Cancelar" button. Only after confirmation is the callable invoked.
6. The credentials tab is only accessible to admins — the `AdminRoute` guard must redirect non-admins to Dashboard.

## Tasks / Subtasks

- [x] T1 — Trocar callable de save: `avalaraAuth` → `saveCredentialsSecurely` (AC: 3, 4)
  - [x] T1.1 — Em `SettingsPage.tsx`, renomear `handleValidate` para `handleSaveCredentials` e trocar a callable de `avalaraAuth` para `saveCredentialsSecurely` de `authService.ts`. Payload idêntico: `{ clientId, clientSecret, environment, tenantId: selectedClientId }`. Ao sucesso: chamar `setCredentials({ clientId, environment, hasSecret: true, savedAt: new Date() })`, chamar `showToast('Credenciais salvas com sucesso', 'success')`, e set `isSavedSuccessfully = true`. Em caso de erro: `showToast('Erro ao salvar credenciais de {environment}. Tente novamente.', 'error')`.
  - [x] T1.2 — Remover os estados `successMessage`, `errorMessage` e a seção `activeFeedback` renderizada acima do formulário em `SettingsPage.tsx` (substituídos pelo `showToast`). Preservar `isValidating` renomeado para `isSaving`.

- [x] T2 — Refatorar `CredentialsForm`: abas sandbox/production + design system (AC: 1, 2)
  - [x] T2.1 — Substituir o `<select>` de ambiente por duas abas ("Sandbox" | "Produção") com estado interno `activeTab: 'sandbox' | 'production'`. A aba ativa determina o `environment` enviado ao pai. Remover a prop `onEnvironmentChange` (não mais necessária — as abas não precisam notificar troca de ambiente; o pai sempre lê o environment do callback de submit).
  - [x] T2.2 — Substituir TODAS as cores hardcoded por CSS variables do design system: fundos → `var(--color-background-raised)`, bordas → `var(--color-border)`, sucesso → `var(--color-status-confirmed)`, erro → `var(--color-status-rejected)`, texto principal → `var(--color-foreground)`, texto secundário → `var(--color-foreground-muted)`. Não criar novas cores inline.
  - [x] T2.3 — Remover os dois `alert()` mortos (linhas ~65 e ~77 em `CredentialsForm.tsx` — os botões já são `disabled` quando as condições são verdadeiras, então os `alert()` são dead code).
  - [x] T2.4 — Remover o estado `saveFeedback` e o banner de 3s em `CredentialsForm.tsx`. O feedback de sucesso/erro vem exclusivamente via `showToast()` do SettingsPage (T1.1). Remover as props `isSaved`, `savedAt` e `isSavedSuccessfully` (redundantes com o sistema de toasts). Remover o banner verde "Salvo no banco de dados" do render.

- [x] T3 — Corrigir fluxo de exclusão: confirmation inline + sem `window.confirm` (AC: 5)
  - [x] T3.1 — Em `CredentialsForm.tsx`, remover o `window.confirm` de `handleDelete`. A função `handleDelete` deve chamar diretamente `onDeleteCredentials({ clientId, environment })` sem nenhuma confirmação local.
  - [x] T3.2 — Em `SettingsPage.tsx`, remover o `window.confirm` de `handleDeleteCredentials` (linha ~992). Adicionar estado `pendingDeleteEnv: 'sandbox' | 'production' | null` (default `null`). Quando `onDeleteCredentials` é chamado pelo form: set `pendingDeleteEnv = environment` em vez de chamar o callable imediatamente.
  - [x] T3.3 — Renderizar painel de confirmação inline no `SettingsPage.tsx` quando `pendingDeleteEnv !== null`. Conteúdo: "Excluir credenciais de **{pendingDeleteEnv}** do tenant **{tenantName}**? Esta ação é irreversível e o token OAuth será invalidado imediatamente." + botão "Confirmar exclusão" (`background: var(--color-status-rejected)`, `color: white`) + botão "Cancelar" (estilo secundário). Ao confirmar: chamar `deleteCredentialsSecurely(selectedClientId, pendingDeleteEnv)` de `authService.ts`, chamar `setCredentials` para limpar estado, `showToast('Credenciais {env} removidas com sucesso', 'success')`. Ao cancelar ou ao concluir: `setPendingDeleteEnv(null)`.

- [x] T4 — Adicionar wrapper `deleteCredentialsSecurely` em `authService.ts` (infra)
  - [x] T4.1 — Adicionar em `hosting/src/services/authService.ts` a função exportada:
    ```typescript
    export async function deleteCredentialsSecurely(
      tenantId: string,
      environment: 'sandbox' | 'production'
    ): Promise<void> {
      const callable = httpsCallable(functions, 'deleteCredentialsSecurely');
      await callable({ tenantId, environment });
    }
    ```
    Seguir o mesmo padrão da função `saveCredentialsSecurely` já existente no arquivo. O `SettingsPage.tsx` passará a importar e usar esta função em vez de `httpsCallable` inline.

- [x] T5 — Verificar guard de rota admin (AC: 6)
  - [x] T5.1 — Verificar que `/settings` está dentro de `AdminRoute` em `AppContent.tsx` (ou equivalente). Se não estiver, adicionar o guard. Confirmar que um usuário com `role !== 'admin'` é redirecionado para `/dashboard`.

- [x] T6 — Build + sprint update
  - [x] T6.1 — `npm run build` (pasta `functions/`) + `npx tsc --noEmit` (pasta `hosting/`). Zero erros TypeScript. Atualizar story Status → `review` e `sprint-status.yaml` → `review`.

## Dev Notes

### Contexto Crítico: O Que Existe — Não Reinventar

O backend (story 2.1) está 100% completo. A história 2.2 é **puramente frontend** — refatoração e correção de UX no componente existente.

**Arquivo principal a ser modificado:**
| Arquivo | Estado | O que muda |
|---|---|---|
| `hosting/src/pages/SettingsPage.tsx` | ✅ Funcional (com bugs) | Troca callable de save, remove double-confirm, remove feedback inline, adiciona confirmation panel |
| `hosting/src/components/CredentialsForm.tsx` | ✅ Funcional (com bugs) | Troca dropdown por abas, remove hardcoded colors, remove dead alert(), remove saveFeedback |
| `hosting/src/services/authService.ts` | ✅ Funcional | Adicionar `deleteCredentialsSecurely` wrapper |

### Callable Correto para Save

O `SettingsPage.tsx` atual chama `avalaraAuth` para salvar credenciais. Isso está **errado por design** — `avalaraAuth` valida E salva (dois efeitos em uma chamada). A story 2.2 migra para `saveCredentialsSecurely` que faz apenas o save.

**Por que migrar:**
- `saveCredentialsSecurely` é o callable certo para CRUD; `avalaraAuth` é para validação/teste
- Separação de responsabilidades limpa
- `saveCredentialsSecurely` já invalida `auth_cache` após save (implementado em 2.1)

**Atenção:** O `avalaraAuth` callable ainda existe no backend — não removê-lo. A migração é só no frontend.

**Função existente em `authService.ts`** que deve ser usada (já existe, só não estava sendo usada pelo SettingsPage):
```typescript
// authService.ts linha ~73
export async function saveCredentialsSecurely(input: {
  clientId: string; clientSecret: string;
  environment: 'sandbox' | 'production'; tenantId: string;
}): Promise<{ success: boolean; message: string; clientId: string }> {
  const callable = httpsCallable(functions, 'saveCredentialsSecurely');
  const response = await callable(input);
  return response.data as any;
}
```

### Regra de Ouro: clientSecret Nunca Chega ao Frontend

- O campo `clientSecret` tem `type="password"` com `autoComplete="new-password"`
- Quando `hasSecret=true`: campo vazio com `placeholder="••••••••"` — nunca preencher com valor real
- O backend retorna apenas `clientId` na resposta; nunca `clientSecret`
- Não adicionar lógica que leia ou persista `clientSecret` no estado local além do input

### Double-Confirm Bug (Deve Ser Corrigido)

O fluxo atual de exclusão dispara **dois** `window.confirm`:
1. Dentro de `CredentialsForm.handleDelete` (linha ~81-85)
2. Dentro de `SettingsPage.handleDeleteCredentials` (linha ~992-997)

O usuário vê dois diálogos de confirmação para uma única ação de exclusão. Corrigir conforme T3.

### Estado que Deve Ser Preservado em `SettingsPage.tsx`

Estas variáveis e comportamentos devem ser mantidos intactos:

1. `selectedClientId` — vem de `useClients()`, é o tenantId usado em todos os callables
2. `useCredentials()` — fonte de verdade do estado de credenciais: `{ clientId, environment, hasSecret, savedAt, setCredentials, clearCredentials }`
3. Após save bem-sucedido: chamar `setCredentials({ clientId, environment, hasSecret: true, savedAt: new Date() })` para atualizar o contexto global
4. Após delete bem-sucedido: chamar `clearCredentials()` ou `setCredentials({ clientId: null, hasSecret: false })` para limpar o contexto global
5. `localStorage.setItem('selectedEnvironment', environment)` — não remover este comportamento ao trocar de aba (mantém persistência do ambiente selecionado)
6. `initialCredentials` sync: `useEffect` que observa `contextClientId/contextHasSecret` e sincroniza para `initialCredentials` — não remover

### Padrão de Toast

Todos os feedbacks de usuário devem usar `showToast()` de `useUI()`:
```typescript
const { showToast } = useUI();
showToast('Credenciais salvas com sucesso', 'success');
showToast('Erro ao salvar credenciais de sandbox. Tente novamente.', 'error');
```

**Não usar:** `window.alert()`, `window.confirm()`, estados de `successMessage`/`errorMessage` inline.

### Design System — CSS Variables Obrigatórias

Substituir todas as cores hardcoded do `CredentialsForm`:
```
#ecfdf5, #86efac, #16a34a → var(--color-status-confirmed) / variantes
#fee2e2, #dc2626, #991b1b → var(--color-status-rejected) / variantes
fundo cards                → var(--color-background-raised)
bordas                     → var(--color-border)
texto principal            → var(--color-foreground)
texto muted                → var(--color-foreground-muted)
primário (botão save)      → var(--color-primary), var(--color-primary-foreground)
```

Exemplo da AdminPage.tsx (padrão correto já em uso):
```tsx
<button style={{
  background: 'var(--color-primary)',
  color: 'var(--color-primary-foreground)',
  border: 'none', borderRadius: '6px', padding: '8px 16px', cursor: 'pointer'
}}>
  Salvar
</button>
```

### Estrutura de Abas (AC1)

Trocar o `<select>` de ambiente por abas, seguindo o padrão já usado em `AdminPage.tsx`:
```tsx
// Estado interno do CredentialsForm
const [activeTab, setActiveTab] = useState<'sandbox' | 'production'>(
  initialCredentials?.environment ?? 'sandbox'
);

// Render das abas
<div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', marginBottom: '16px' }}>
  {(['sandbox', 'production'] as const).map(env => (
    <button
      key={env}
      onClick={() => setActiveTab(env)}
      style={{
        padding: '8px 16px', border: 'none', background: 'none',
        borderBottom: activeTab === env ? '2px solid var(--color-primary)' : '2px solid transparent',
        color: activeTab === env ? 'var(--color-foreground)' : 'var(--color-foreground-muted)',
        cursor: 'pointer', fontWeight: activeTab === env ? 600 : 400,
      }}
    >
      {env === 'sandbox' ? 'Sandbox' : 'Produção'}
    </button>
  ))}
</div>
```

### Props do CredentialsForm após Refatoração

Props que **permanecem:**
- `onSave(creds: {clientId, clientSecret, environment})` — renomear `onValidate` → `onSave`
- `onDeleteCredentials(payload: {clientId, environment})` — mantida (sem confirm interno)
- `initialCredentials: { clientId, environment, hasSecret } | null` — mantida

Props que **são removidas:**
- `onEnvironmentChange` — abas gerenciam ambiente internamente
- `isSaved`, `savedAt` — banner "salvo" removido
- `isSavedSuccessfully` — feedback via toast
- `currentEnv` — redundante com `activeTab` interno
- `isValidating` renomeado para `isSaving` para clareza

### Painel de Confirmação de Exclusão

O painel deve ser renderizado inline no SettingsPage (não `window.confirm`), seguindo o padrão visual dos outros diálogos de exclusão já existentes na app:
```tsx
{pendingDeleteEnv && (
  <div style={{
    padding: '16px', borderRadius: '8px', border: '1px solid var(--color-status-rejected)',
    background: 'var(--color-background-raised)', marginBottom: '12px'
  }}>
    <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--color-foreground)' }}>
      Excluir credenciais de <strong>{pendingDeleteEnv}</strong> do tenant <strong>{tenantName}</strong>?
      Esta ação é irreversível e o token OAuth será invalidado imediatamente.
    </p>
    <div style={{ display: 'flex', gap: '8px' }}>
      <button
        onClick={handleConfirmDelete}
        disabled={isDeletingCredentials}
        style={{ background: 'var(--color-status-rejected)', color: 'white', border: 'none',
          borderRadius: '6px', padding: '8px 16px', cursor: 'pointer' }}
      >
        {isDeletingCredentials ? 'Excluindo...' : 'Confirmar exclusão'}
      </button>
      <button
        onClick={() => setPendingDeleteEnv(null)}
        style={{ background: 'var(--color-background-raised)', border: '1px solid var(--color-border)',
          borderRadius: '6px', padding: '8px 16px', cursor: 'pointer' }}
      >
        Cancelar
      </button>
    </div>
  </div>
)}
```

### Padrão Cold-Start / Callables

`authService.ts` importa `functions` do firebase config, não de um lazy getter — isso é normal no frontend (o Firebase SDK inicializa antes do React). O padrão é:
```typescript
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config'; // (ou caminho equivalente)
```

Verificar o import correto olhando as funções já existentes em `authService.ts` (ex: `saveCredentialsSecurely` na linha ~73) e usar o mesmo padrão.

### Guard de Rota Admin

Verificar `AppContent.tsx` ou `App.tsx` para confirmar que a rota `/settings` (que renderiza `SettingsPage`) está dentro de um componente `AdminRoute` (ou equivalente) que redireciona não-admins para `/dashboard`. Se já estiver protegido, apenas documentar no story. Se não, adicionar o guard como parte de T5.1.

### Lições da Story 2.1 (Aplicáveis Aqui)

- **Nunca usar `window.confirm`** — todos os outros padrões de confirmação destrutiva na app já usam state + render condicional (ex: exclusão de tenant em `AdminPage.tsx`)
- **CSS variables obrigatórias** — o design system dark está completamente implementado; qualquer cor hardcoded é um bug
- **`showToast()` de `useUI()`** é o único mecanismo de feedback ao usuário aprovado
- **Após chamar callable, sempre atualizar contexto global** via `setCredentials()` — o contexto é a fonte de verdade usada por outras páginas

### Referências

- Callable save: [functions/src/callables/saveCredentialsSecurely.ts](functions/src/callables/saveCredentialsSecurely.ts)
- Callable delete: [functions/src/callables/deleteCredentialsSecurely.ts](functions/src/callables/deleteCredentialsSecurely.ts)
- Wrapper save existente: [hosting/src/services/authService.ts](hosting/src/services/authService.ts) (linha ~73)
- Componente atual: [hosting/src/components/CredentialsForm.tsx](hosting/src/components/CredentialsForm.tsx)
- Página principal: [hosting/src/pages/SettingsPage.tsx](hosting/src/pages/SettingsPage.tsx)
- Padrão de abas: [hosting/src/pages/AdminPage.tsx](hosting/src/pages/AdminPage.tsx)
- Context hook: [hosting/src/context/useAppHooks.ts](hosting/src/context/useAppHooks.ts) — `useCredentials()`, `useUI()`

## Dev Agent Record

### Agent Model Used

claude-sonnet-4-6

### Debug Log References

- T5.1: `/settings` já estava dentro de `AdminRoute` em `AppContent.tsx` (linha 163). `AdminRoute` verifica `userProfile.role !== 'admin'` e redireciona para `/dashboard`. Nenhuma mudança necessária.
- T2.4: Props `isSaved`, `savedAt`, `isSavedSuccessfully`, `currentEnv` e `onEnvironmentChange` completamente removidas de `CredentialsForm`. O estado `isSavedSuccessfully` foi mantido em `SettingsPage` apenas para sincronização interna, mas não mais passado ao form.
- T1.2: `activeFeedback` mantido para abas `profile`, `new-client` e `link-users` — somente o bloco de credenciais foi removido dele.
- `contextSavedAt` mantido na desestruturação de `useCredentials` pois o `useEffect` de sync ainda inclui na lista de dependências.

### Completion Notes List

- T1: `handleValidate` renomeado para `handleSaveCredentials`. Callable trocado de `avalaraAuth` (inline `httpsCallable`) para `saveCredentialsSecurely` importado de `authService.ts`. Feedback via `showToast`. Estados `errorMessage` e `successMessage` removidos.
- T2: `CredentialsForm` reescrito — `<select>` substituído por tabs, `activeTab` controla ambiente, `localStorage.setItem` na troca de tab, todas as cores hardcoded substituídas por CSS variables, `alert()` mortos e `window.confirm` removidos, `saveFeedback` e banners removidos.
- T3: `handleDeleteCredentials` agora apenas seta `pendingDeleteEnv`. `handleConfirmDelete` executa o callable. Painel inline renderizado em `SettingsPage` com botões de confirmar/cancelar usando `var(--color-status-rejected)`.
- T4: `deleteCredentialsSecurely(tenantId, environment)` adicionado em `authService.ts` seguindo padrão de `saveCredentialsSecurely`.
- T5: Sem mudança necessária — rota já protegida.
- T6: `npm run build` (functions) e `npx tsc --noEmit` (hosting) sem erros.

### File List

- `hosting/src/pages/SettingsPage.tsx`
- `hosting/src/components/CredentialsForm.tsx`
- `hosting/src/services/authService.ts`

## Change Log

| Data | Versão | Descrição | Autor |
|---|---|---|---|
| 2026-06-10 | 0.1 | Story criada — análise de gaps: callable errado (avalaraAuth→saveCredentialsSecurely), double-confirm, hardcoded colors, window.confirm/alert | claude-sonnet-4-6 |
| 2026-06-10 | 1.0 | Implementação completa — callable migrado, abas, CSS vars, confirmation inline, deleteCredentialsSecurely wrapper | claude-sonnet-4-6 |
| 2026-06-11 | 1.1 | Review patches — pendingDeleteEnv reset on client change (bug#1), onEnvironmentChange restaurado para trigger Firestore reload (bug#2), isSavedSuccessfully removido, payload.clientId vestigial removido, handleDelete sync, deleteCredentialsSecurely tipado | claude-sonnet-4-6 |
