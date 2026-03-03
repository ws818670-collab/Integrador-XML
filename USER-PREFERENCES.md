# Sistema de Preferências do Usuário

## 📋 Visão Geral

Sistema completo de gerenciamento de preferências de usuário com suporte a **modo escuro/claro**, **densidade de interface** e **padrões de visualização de logs**. As preferências são persistidas no Firestore e aplicadas automaticamente.

## ✨ Funcionalidades Implementadas

### 1. Temas (Light/Dark/System)
- ✅ **Tema Claro**: Interface clara com alta legibilidade
- ✅ **Tema Escuro**: Modo escuro para ambientes com pouca luz
- ✅ **Tema Sistema**: Detecta automaticamente preferência do sistema operacional
- ✅ **Detecção automática**: Listener para mudanças de tema do sistema
- ✅ **Transições suaves**: CSS transitions entre temas

### 2. Densidade de Interface
- ✅ **Confortável**: Maior espaçamento (padrão)
- ✅ **Compacto**: Menor espaçamento para mais informações na tela
- ⏳ Aplicação visual das densidades (Fase 4)

### 3. Padrões de Logs
- ✅ Filtros de status salvos (`all`, `success`, `failure`, `pending`)
- ✅ Filtros de modelo salvos (`all`, `55`, `57`)
- ✅ Modo de visualização salvo (`table`, `cards`)
- ⏳ Aplicação dos filtros ao abrir página de logs (Fase 4)

## 🗂️ Estrutura de Arquivos

```
hosting/src/
├── types/
│   └── preferences.ts              # Type definitions
├── services/
│   └── preferencesService.ts       # CRUD operations + caching
├── utils/
│   └── cache.ts                    # Dual-layer cache (memory + localStorage)
├── hooks/
│   └── useTheme.ts                 # Theme application hook
├── context/
│   ├── AppProvider.tsx             # Global state with preferences
│   └── useAppHooks.ts              # usePreferences hook
└── components/
    ├── ThemeToggle.tsx             # Theme selector component
    └── ThemeToggle.css             # Theme toggle styles
```

## 📊 Tipos TypeScript

```typescript
// Preferência de tema
type ThemePreference = 'light' | 'dark' | 'system';

// Preferência de densidade
type DensityPreference = 'comfortable' | 'compact';

// Modo de visualização de logs
type LogsViewMode = 'table' | 'cards';

// Preferências de logs
interface LogsPreferences {
  statusFilter: 'all' | 'success' | 'failure' | 'pending';
  modeloFilter: 'all' | '55' | '57';
  viewMode: LogsViewMode;
}

// Preferências completas
interface UserPreferences {
  theme: ThemePreference;
  density: DensityPreference;
  logsDefaults: LogsPreferences;
}
```

## 🎨 Sistema de Cores

### Tema Claro (Light Theme)
```css
--bg: #F9FAFB;
--surface-1: #FFFFFF;
--surface-2: #F3F4F6;
--stroke: rgba(0, 0, 0, 0.08);
--text-primary: #111827;
--text-secondary: #6B7280;
--accent: #2563eb;
--accent-strong: #1d4ed8;
```

### Tema Escuro (Dark Theme)
```css
--bg: #0a0f1e;
--surface-1: #121a2c;
--surface-2: #1a2438;
--stroke: rgba(255, 255, 255, 0.08);
--text-primary: #e2e8f0;
--text-secondary: #94a3b8;
--accent: #3B82F6;
--accent-strong: #2563EB;
```

## 🔧 Como Usar

### Acessar Preferências no Componente

```typescript
import { usePreferences } from '../context/useAppHooks';

function MyComponent() {
  const { preferences, setTheme, setDensity, setLogsDefaults } = usePreferences();

  // Ler preferências
  const currentTheme = preferences.theme;
  const currentDensity = preferences.density;

  // Alterar tema
  const handleThemeChange = () => {
    setTheme('dark'); // ou 'light', 'system'
  };

  // Alterar densidade
  const handleDensityChange = () => {
    setDensity('compact'); // ou 'comfortable'
  };

  // Alterar padrões de logs
  const handleLogsChange = () => {
    setLogsDefaults({
      statusFilter: 'success',
      modeloFilter: '55',
      viewMode: 'cards',
    });
  };

  return <div>...</div>;
}
```

### Acessar Cache Manualmente

```typescript
import { getCache, setCache, clearCache } from '../utils/cache';

// Salvar no cache (10 minutos de TTL)
setCache('myKey', myData, 600000);

// Ler do cache
const cachedData = getCache<MyType>('myKey');
if (cachedData) {
  // Usar dados em cache
}

// Limpar cache específico
clearCache('myKey');
```

## 🚀 Fluxo de Carregamento

1. **Autenticação do usuário**
   - `auth.currentUser.uid` disponível

2. **Carregamento automático**
   - `getUserPreferences(uid)` é chamado
   - Verifica cache (TTL 10 minutos)
   - Se não houver cache, busca no Firestore

3. **Aplicação do tema**
   - `useTheme(preferences.theme)` adiciona classe CSS ao `<html>`
   - Classes: `.light-theme` ou `.dark-theme`
   - Se `theme='system'`, detecta via `window.matchMedia`

4. **Salvamento automático**
   - Qualquer alteração via `setTheme`, `setDensity` ou `setLogsDefaults`
   - Atualiza estado local imediatamente
   - Salva no Firestore em background
   - Atualiza cache

## 📁 Estrutura no Firestore

```
users/
  {uid}/
    preferences/
      ui/                     # Documento de preferências
        theme: "dark"
        density: "comfortable"
        logsDefaults:
          statusFilter: "all"
          modeloFilter: "all"
          viewMode: "table"
```

## 🎯 Padrões (Defaults)

```typescript
export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',           // Detecta automaticamente
  density: 'comfortable',    // Mais espaçoso
  logsDefaults: {
    statusFilter: 'all',     // Mostra todos logs
    modeloFilter: 'all',     // Mostra todos modelos
    viewMode: 'table',       // Visualização em tabela
  },
};
```

## 🔄 Cache Strategy

- **Layer 1**: Memória (Map JavaScript)
- **Layer 2**: localStorage (persistência entre reloads)
- **TTL padrão**: 10 minutos para preferências
- **Invalidação**: Automática ao salvar novas preferências

## 🧪 Testando o Sistema

### 1. Testar Troca de Tema
1. Fazer login no sistema
2. Clicar no ThemeToggle na NavBar
3. Observar mudança imediata na interface
4. Recarregar página → tema deve persistir

### 2. Testar Tema Sistema
1. Selecionar "Sistema" no ThemeToggle
2. Mudar tema no sistema operacional (Windows: Configurações > Personalização > Cores)
3. Observar mudança automática

### 3. Validar Persistência
1. Fazer logout
2. Fazer login novamente
3. Verificar se tema salvo foi aplicado

### 4. Validar Cache
```javascript
// No console do navegador
localStorage.getItem('preferences_USER_UID_HERE')
// Deve retornar JSON com preferences + expiration
```

## 📈 Próximos Passos

### Fase 4A: Aplicar Densidade
- [ ] Criar classes CSS `.density-comfortable` e `.density-compact`
- [ ] Ajustar espaçamentos em listas, cards, tabelas
- [ ] Testar legibilidade em ambas densidades

### Fase 4B: Aplicar Padrões de Logs
- [ ] Ler `preferences.logsDefaults` na página de Logs
- [ ] Aplicar filtros automaticamente ao carregar
- [ ] Salvar mudanças do usuário como novos padrões

### Fase 5: UI de Configurações Completa
- [ ] Criar modal/drawer "Configurações"
- [ ] Seção "Aparência" (tema + densidade)
- [ ] Seção "Logs" (filtros padrão)
- [ ] Preview em tempo real das mudanças

## 🐛 Troubleshooting

### Tema não aplica ao carregar
- Verificar se `useTheme` está sendo chamado no `AppProvider`
- Inspecionar elemento `<html>` → deve ter classe `.light-theme` ou `.dark-theme`
- Verificar console para erros de carregamento

### Preferências não salvam
- Verificar autenticação: `auth.currentUser` deve existir
- Verificar console para erros de Firestore
- Validar regras de segurança do Firestore

### Cache não funciona
- Limpar localStorage: `localStorage.clear()`
- Verificar TTL não expirado
- Testar `getCache`/`setCache` manualmente no console

## 📚 Referências

- **Firestore**: https://firebase.google.com/docs/firestore
- **CSS Variables**: https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties
- **prefers-color-scheme**: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme
- **localStorage**: https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage

---

**Última atualização**: 13/01/2026  
**Status**: ✅ Sistema base completo - Aplicação de densidade e filtros de logs pendente (Fase 4)
