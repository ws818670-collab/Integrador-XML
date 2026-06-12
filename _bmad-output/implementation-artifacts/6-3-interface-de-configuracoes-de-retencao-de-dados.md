---
baseline_commit: "876433b"
---

# História 6.3: Interface de Configurações de Retenção de Dados

**Épico:** 6 — Retenção e Ciclo de Vida de Dados
**Status:** review

## Story

Como admin,
Quero configurar a política de retenção de dados de cada tenant e acionar limpeza manual diretamente pela interface,
Para que eu gerencie o ciclo de vida dos dados sem precisar de acesso técnico ao backend.

## Acceptance Criteria

1. Aba `/settings?tab=retention` acessível apenas para admin; não-admin redirecionado para `/dashboard`
2. A aba "Retenção" aparece no menu `settingsTabs` apenas para admins
3. Página exibe campo numérico com valor atual de `retentionDays` (carregado via `setRetentionPolicy` callable ou lido do Firestore); texto explicativo: "Dados expiram após X dias. Próxima limpeza automática: pelo Firestore TTL."
4. Botão "Salvar" invoca `setRetentionPolicy` callable com `{ tenantId, retentionDays }` e exibe toast de sucesso/erro
5. Botão "Executar Limpeza Manual" abre diálogo de confirmação com texto: "Todos os dados expirados do tenant [nome] serão removidos permanentemente. Esta ação não pode ser desfeita." e botão de confirmação em estilo danger (vermelho)
6. Após confirmar, `triggerManualCleanup` callable é invocada; toast exibe "Limpeza concluída. X documentos removidos." ou "Nenhum dado expirado encontrado." se deletedCount == 0
7. `npx tsc --noEmit` em `hosting/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Criar `hosting/src/components/RetentionSettings.tsx` (AC: 3–6)
  - [x] Props: `tenantId: string`
  - [x] State: `retentionDays: number` (default 90), `loading: boolean`, `busy: boolean`, `msg: string | null`, `cleanupOpen: boolean`
  - [x] Carregar `retentionDays` atual do Firestore: `tenantDoc(tenantId, 'config', 'settings')` via `getDoc`
  - [x] Botão "Salvar": chama `setRetentionPolicy` callable; toast de sucesso/erro
  - [x] Botão "Executar Limpeza Manual": abre `cleanupOpen = true`
  - [x] Dialog de confirmação: overlay `position: fixed`; texto de aviso; botão danger vermelho
  - [x] Após confirmar: chama `triggerManualCleanup`; fecha dialog; toast com resultado

- [x] Task 2: Modificar `hosting/src/pages/SettingsPage.tsx` (AC: 1, 2)
  - [x] Adicionar `'retention'` ao tipo `SettingsTab`
  - [x] Adicionar `{ id: 'retention', label: 'Retenção', icon: '🗑️' }` ao `settingsTabs` (admin only)
  - [x] Adicionar `'retention'` ao `allowedTabs`
  - [x] Importar e renderizar `<RetentionSettings tenantId={selectedClientId || ''} />`

- [x] Task 3: Build check (AC: 7)
  - [x] `npx tsc --noEmit` em `hosting/` — zero erros

- [x] Task 4: Atualizar sprint-status.yaml
  - [x] `6-3-...` → `review`

## Dev Notes

### Carregar retentionDays do Firestore (frontend)

```typescript
import { doc, getDoc } from 'firebase/firestore';
import { firestore } from '../firebase-config';

const snap = await getDoc(doc(firestore, 'tenants', tenantId, 'config', 'settings'));
if (snap.exists()) {
  const d = snap.data()?.retentionDays;
  if (typeof d === 'number' && d > 0) setRetentionDays(d);
}
```

### Callables (frontend)

```typescript
const setRetentionPolicyFn = httpsCallable(functions, 'setRetentionPolicy');
const triggerManualCleanupFn = httpsCallable(functions, 'triggerManualCleanup');

// Salvar:
await setRetentionPolicyFn({ tenantId, retentionDays });

// Limpar:
const result = await triggerManualCleanupFn({ tenantId });
const { deletedCount } = result.data as { deletedCount: number };
```

### Dialog de confirmação (danger)

```tsx
{cleanupOpen && (
  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '480px', maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
      <h3 style={{ color: '#991b1b', margin: '0 0 12px 0' }}>⚠️ Confirmar Limpeza Manual</h3>
      <p>Todos os dados expirados do tenant serão removidos permanentemente. Esta ação não pode ser desfeita.</p>
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
        <button onClick={() => setCleanupOpen(false)}>Cancelar</button>
        <button onClick={handleCleanup} style={{ background: '#dc2626', color: 'white', border: 'none', borderRadius: '6px', padding: '8px 16px', cursor: 'pointer', fontWeight: 600 }}>
          {busy ? 'Limpando…' : 'Confirmar Limpeza'}
        </button>
      </div>
    </div>
  </div>
)}
```

### selectedClientId em SettingsPage

O `selectedClientId` já existe em SettingsPage. Passá-lo como `tenantId` prop do `RetentionSettings`.

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `RetentionSettings.tsx`: carrega `retentionDays` via Firestore `getDoc`; input numérico (1–3650); botão "Salvar" chama `setRetentionPolicy` callable; botão "Executar Limpeza Manual" abre dialog `position: fixed`; dialog com texto de aviso explícito e botão danger (#dc2626); após confirmar chama `triggerManualCleanup` e exibe toast com contagem ou "Nenhum dado expirado encontrado."
- `SettingsPage.tsx`: `SettingsTab` expandido com `'retention'`; tab adicionada ao `settingsTabs` (admin only); `allowedTabs` atualizado; `RetentionSettings` importado e renderizado condicionalmente
- `npx tsc --noEmit` em `hosting/`: zero erros

## File List

**Novos arquivos:**
- `hosting/src/components/RetentionSettings.tsx`

**Arquivos modificados:**
- `hosting/src/pages/SettingsPage.tsx`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
