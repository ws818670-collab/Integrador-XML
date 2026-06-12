---
baseline_commit: "cb0f44d"
---

# História 5.5: Interface — Tax Code Overrides com Importação em Lote via Excel

**Épico:** 5 — Configuração Fiscal — Regras de Mapeamento e Tax Codes
**Status:** review

## Story

Como admin,
Quero gerenciar overrides de códigos fiscais por tenant e importá-los em lote via planilha,
Para que eu configure as particularidades de cada cliente sem precisar fazer edições manuais uma a uma.

## Acceptance Criteria

1. Aba `/settings?tab=tax-codes` acessível apenas para admin; não-admin redirecionado para `/dashboard`
2. Tabela exibe overrides do tenant selecionado com colunas: Código Original, Código Customizado, Descrição, Última atualização, Usuário — códigos em `font-family: monospace`
3. Edição inline: ao clicar em "Editar" em uma linha, campos `customCode` e `description` ficam editáveis; confirmar chama `manageTaxCodeOverrides` callable com action "upsert"
4. Botão "Importar via Excel" abre painel overlay com zona drag-and-drop ou seleção de arquivo `.xlsx`; arquivo parseado via biblioteca `xlsx` (SheetJS) para extrair pares `{originalCode, customCode, description?}`; preview "X overrides encontrados" antes de confirmar
5. Ao confirmar importação, callable invocada com action "bulk-import"; resultado exibido: "X criados · Y atualizados" ou mensagem de erro
6. Botão "Excluir" por linha; confirmação via `window.confirm`; callable com action "delete"; linha desaparece após sucesso
7. Após qualquer operação, tabela é recarregada automaticamente (lê novamente do Firestore)
8. Dependência `xlsx` adicionada a `hosting/package.json`
9. `npx tsc --noEmit` em `hosting/` retorna zero erros

## Tasks / Subtasks

- [x] Task 1: Instalar dependência `xlsx` (AC: 8)
  - [x] `npm install xlsx` em `hosting/`
  - [x] Verificar que o build não quebra

- [x] Task 2: Criar `hosting/src/components/TaxCodeSettings.tsx` (AC: 2–7)
  - [x] Props: `tenantId: string`
  - [x] Import `xlsx` para parsing: `import * as XLSX from 'xlsx'`
  - [x] State: `overrides: TaxCodeOverride[]`, `loading: boolean`, `error: string | null`
  - [x] State para edição inline: `editingCode: string | null`, `editValues: { customCode: string; description: string }`
  - [x] State para importação: `importOpen: boolean`, `parsedOverrides: Array<{...}> | null`, `importMessage: string | null`
  - [x] Função `loadOverrides()`: `getDocs(collection(firestore, 'tenants', tenantId, 'taxCodeOverrides'))`
  - [x] Chamar `loadOverrides()` ao montar e após qualquer operação bem-sucedida
  - [x] Renderizar tabela com 5 colunas + coluna de ações
  - [x] Edição inline: botão "Editar" → campos input; botão "Salvar" chama callable upsert
  - [x] Parsing Excel via SheetJS; colunas: originalCode, customCode, description?; preview antes de confirmar
  - [x] Dialog de importação com zona drag-and-drop + input file; preview "X overrides encontrados"
  - [x] Botão Excluir com `window.confirm` → callable delete
  - [x] Campos de código em estilo monospace

- [x] Task 3: Modificar `hosting/src/pages/SettingsPage.tsx` (AC: 1)
  - [x] Adicionar `'tax-codes'` ao tipo `SettingsTab` (junto com fiscal-rules na mesma edição)
  - [x] Adicionar tab ao `settingsTabs` (admin only)
  - [x] Adicionar `'tax-codes'` ao `allowedTabs`
  - [x] Renderização condicional e import adicionados

- [x] Task 4: Build check (AC: 9)
  - [x] `npx tsc --noEmit` em `hosting/` — zero erros

- [x] Task 5: Atualizar sprint-status.yaml
  - [x] `5-5-...` → `review`

## Dev Notes

### Ler taxCodeOverrides do Firestore (frontend)

```typescript
import { collection, getDocs } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import type { TaxCodeOverride } from '../types/fiscalRules'; // usar o tipo correto
```

Mas `TaxCodeOverride` está em `hosting/src/types/fiscalRules.ts`? Não — está apenas em `functions/src/types/taxCodeOverride.ts`. Precisamos de uma interface frontend. 

**Solução**: criar interface local em `TaxCodeSettings.tsx`:
```typescript
interface TaxCodeOverride {
  originalCode: string;
  customCode: string;
  description?: string;
  updatedAt: { toDate(): Date } | Date; // Firestore Timestamp compat
  updatedBy: string;
}
```

### Parsing de Excel com SheetJS

```typescript
import * as XLSX from 'xlsx';

const parseExcelFile = (file: File): Promise<Array<{originalCode: string; customCode: string; description?: string}>> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target?.result as ArrayBuffer;
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<{originalCode?: string; customCode?: string; description?: string}>(sheet);
      const overrides = rows
        .filter(r => r.originalCode && r.customCode)
        .map(r => ({ originalCode: String(r.originalCode), customCode: String(r.customCode), description: r.description ? String(r.description) : undefined }));
      resolve(overrides);
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
};
```

### Callable manageTaxCodeOverrides (frontend)

```typescript
const manageTaxCodeOverridesFn = httpsCallable(functions, 'manageTaxCodeOverrides');

// upsert:
await manageTaxCodeOverridesFn({ action: 'upsert', tenantId, originalCode, customCode, description });

// bulk-import:
const result = await manageTaxCodeOverridesFn({ action: 'bulk-import', tenantId, overrides });
const { created, updated, errors } = (result.data as any);

// delete:
await manageTaxCodeOverridesFn({ action: 'delete', tenantId, originalCode });
```

### Drag-and-drop simples (sem biblioteca)

```tsx
<div
  onDragOver={e => e.preventDefault()}
  onDrop={async e => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }}
  style={{ border: '2px dashed #94a3b8', borderRadius: '8px', padding: '32px', textAlign: 'center', cursor: 'pointer' }}
>
  <input type="file" accept=".xlsx" onChange={e => e.target.files?.[0] && handleFileSelect(e.target.files[0])} style={{ display: 'none' }} id="excel-upload" />
  <label htmlFor="excel-upload" style={{ cursor: 'pointer' }}>Clique ou arraste um arquivo .xlsx aqui</label>
</div>
```

### Formatação de datas do Firestore

```typescript
const formatDate = (ts: { toDate(): Date } | Date) => {
  const d = ts instanceof Date ? ts : ts.toDate();
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};
```

## Dev Agent Record

### Debug Log
_(sem bloqueios)_

### Completion Notes
- `TaxCodeSettings.tsx`: lê taxCodeOverrides via Firestore `getDocs` direto; tabela com 5+1 colunas; edição inline com campos input para customCode e description; parseExcelFile() usa SheetJS XLSX.read; drag-and-drop + file input sem biblioteca extra; dialog importação com preview "X overrides encontrados" + bulk-import; delete com window.confirm; campos de código em monospace
- `SettingsPage.tsx`: tax-codes adicionado junto com fiscal-rules (mesma edição); TaxCodeSettings importado e renderizado
- xlsx v0.18.5 instalado em hosting/package.json
- `npx tsc --noEmit` em `hosting/`: zero erros

## File List

**Novos arquivos:**
- `hosting/src/components/TaxCodeSettings.tsx`

**Arquivos modificados:**
- `hosting/src/pages/SettingsPage.tsx`
- `hosting/package.json` (+ package-lock.json)
- `_bmad-output/implementation-artifacts/sprint-status.yaml`

## Change Log

| Data | Mudança |
|------|---------|
| 2026-06-12 | Story criada |
