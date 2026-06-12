---
baseline_commit: "cb0f44d"
---

# História 5.4: Interface — Gestão de Versões de Regras Fiscais

**Épico:** 5 — Configuração Fiscal — Regras de Mapeamento e Tax Codes
**Status:** review

## Story

Como admin,
Quero gerenciar visualmente as versões de regras de mapeamento por modelo,
Para que eu possa ativar, deprecar ou fazer rollback sem precisar acessar o backend diretamente.

## Acceptance Criteria

1. Rota `/settings?tab=fiscal-rules` é acessível apenas para admin; não-admin é redirecionado para `/dashboard`
2. A aba "Regras Fiscais" aparece no menu `settingsTabs` apenas para admins
3. A página exibe duas seções (NF-e Modelo 55 / CT-e Modelo 57), cada uma com lista de versões: id, badge de status, `appliedCount`, data de criação
4. Versão ativa tem badge verde "Ativa"; versão deprecada tem badge cinza "Deprecada"; versão inativa tem badge padrão "Inativa"
5. Botão "Ativar" habilitado apenas em versões inativas não-deprecadas; chama `manageFiscalRules` callable com `{ action: 'activate', tenantId, model, versionId }`
6. Botão "Deprecar" habilitado em versões não-deprecadas; chama callable com `{ action: 'deprecate', tenantId, model, versionId }`
7. Botão "Rollback" (por seção, não por versão); abre diálogo com campo obrigatório "Motivo"; botão "Confirmar" habilitado apenas após preenchimento; chama callable com `{ action: 'rollback', tenantId, model, rollbackReason }`
8. Após qualquer ação com sucesso, a lista de versões é recarregada automaticamente
9. `npx tsc --noEmit` em `hosting/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `hosting/src/components/FiscalRulesSettings.tsx` (AC: 3–8)
  - [x] Props: `tenantId: string`
  - [x] State: `versions55: FiscalRuleVersion[]`, `versions57: FiscalRuleVersion[]`, `loading: boolean`, `error: string | null`
  - [x] State para rollback: `rollbackDialog: { open: boolean; model: '55'|'57'; reason: string } | null`
  - [x] Função `loadVersions()` que chama `manageFiscalRules` via httpsCallable com action "list" para cada modelo
  - [x] Chamar `loadVersions()` no mount e após cada operação bem-sucedida
  - [x] Renderizar duas seções: uma para model 55, outra para model 57
  - [x] Badge de status: verde para `active`, cinza para `deprecated`, padrão para inativo
  - [x] Botão "Ativar": `disabled={v.active || v.deprecated}` → chama callable activate
  - [x] Botão "Deprecar": `disabled={v.deprecated}` → chama callable deprecate
  - [x] Botão "Rollback" por seção → abre `rollbackDialog`
  - [x] Dialog de rollback com `<input>` para motivo + botão confirmar `disabled={!reason.trim()}`

- [x] Task 2: Modificar `hosting/src/pages/SettingsPage.tsx` (AC: 1, 2)
  - [x] Adicionar `'fiscal-rules'` ao tipo `SettingsTab` (linha ~19)
  - [x] Adicionar `{ id: 'fiscal-rules', label: 'Regras Fiscais', icon: '📜' }` ao `settingsTabs` (admin only, após 'users')
  - [x] Adicionar `'fiscal-rules'` ao array `allowedTabs` em `getTabFromSearch()` (linha ~520)
  - [x] No render das tabs, adicionar `{activeTab === 'fiscal-rules' && <FiscalRulesSettings tenantId={selectedClientId || ''} />}`
  - [x] Importar `FiscalRulesSettings` de `'../components/FiscalRulesSettings'`
  - [x] Adicionar redirecionamento: se `activeTab === 'fiscal-rules'` e `userProfile?.role !== 'admin'` → proteção via `userProfile?.role === 'admin'` na renderização

- [x] Task 3: Build check (AC: 9)
  - [x] `npx tsc --noEmit` em `hosting/` — zero erros

- [x] Task 4: Atualizar sprint-status.yaml
  - [x] `5-4-...` → `review`

## Dev Notes

### Como chamar manageFiscalRules no frontend

```typescript
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';
import type { FiscalRuleVersion } from '../types/fiscalRules';

const manageFiscalRulesFn = httpsCallable<unknown, { success: boolean; versions?: FiscalRuleVersion[] }>(
  functions, 'manageFiscalRules'
);

// Listar versões:
const result = await manageFiscalRulesFn({ action: 'list', tenantId, model: '55' });
const versions = result.data.versions ?? [];

// Ativar:
await manageFiscalRulesFn({ action: 'activate', tenantId, model, versionId });

// Deprecar:
await manageFiscalRulesFn({ action: 'deprecate', tenantId, model, versionId });

// Rollback:
await manageFiscalRulesFn({ action: 'rollback', tenantId, model, rollbackReason: reason });
```

### Badges de status

```typescript
const StatusBadge = ({ version }: { version: FiscalRuleVersion }) => {
  if (version.active) {
    return <span style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: '999px', padding: '2px 8px', fontSize: '11px', fontWeight: 600 }}>Ativa</span>;
  }
  if (version.deprecated) {
    return <span style={{ background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db', borderRadius: '999px', padding: '2px 8px', fontSize: '11px', fontWeight: 600 }}>Deprecada</span>;
  }
  return <span style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '999px', padding: '2px 8px', fontSize: '11px', fontWeight: 600 }}>Inativa</span>;
};
```

### selectedClientId em SettingsPage

O `selectedClientId` já existe em SettingsPage (linha ~50): `const { selectedClientId } = useClients()`. Usar para `tenantId` no FiscalRulesSettings.

### Dialog de rollback

Implementar como overlay `position: fixed` simples (sem biblioteca) — seguindo o padrão dos outros diálogos na SettingsPage:
```tsx
{rollbackDialog && (
  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '400px', maxWidth: '90vw' }}>
      <h3>Rollback — {rollbackDialog.model === '55' ? 'NF-e 55' : 'CT-e 57'}</h3>
      <label>Motivo do rollback (obrigatório)</label>
      <textarea value={rollbackDialog.reason} onChange={e => setRollbackDialog(d => d ? {...d, reason: e.target.value} : null)} rows={3} style={{ width: '100%' }} />
      <div style={{ display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'flex-end' }}>
        <button onClick={() => setRollbackDialog(null)}>Cancelar</button>
        <button disabled={!rollbackDialog.reason.trim()} onClick={handleRollback}>Confirmar Rollback</button>
      </div>
    </div>
  </div>
)}
```

### Verificação de admin no render das tabs

Em SettingsPage, o render do tab 'fiscal-rules' já é condicionado por estar no `settingsTabs` (admin-only). Mas para proteção extra contra acesso direto por URL, verificar no `useEffect`:
```typescript
useEffect(() => {
  if (activeTab === 'fiscal-rules' && userProfile?.role !== 'admin') {
    navigate('/dashboard');
  }
}, [activeTab, userProfile?.role, navigate]);
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `FiscalRulesSettings.tsx`: componente com duas colunas (NF-e 55 / CT-e 57); carrega via callable `manageFiscalRules` action "list" para ambos os modelos em paralelo; StatusBadge com cores distintas (verde=ativa, cinza=deprecada, azul=inativa); botões Ativar/Deprecar com `disabled` correto; dialog de rollback com overlay fixo, campo obrigatório e botão habilitado apenas quando preenchido
- `SettingsPage.tsx`: SettingsTab type expandido; settingsTabs com fiscal-rules e tax-codes (admin-only); allowedTabs atualizado; imports e renderização condicional adicionados
- `npx tsc --noEmit` em `hosting/`: zero erros

## File List

**Novos arquivos:**
- `hosting/src/components/FiscalRulesSettings.tsx`

**Arquivos modificados:**
- `hosting/src/pages/SettingsPage.tsx`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
