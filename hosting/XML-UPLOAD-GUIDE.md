# 📁 Upload de Arquivos XML - Guia de Uso

## 📋 Resumo

O novo componente **XMLUploadPanel** permite que os usuários façam upload de arquivos XML (NF-e modelo 55 ou CT-e modelo 57) diretamente da interface frontend antes de executar a integração com a plataforma Avalara.

## 🎯 Funcionalidades

### ✅ Principais Features

1. **Upload por Drag & Drop**
   - Arraste arquivos XML diretamente na zona de drop
   - Suporte a múltiplos arquivos simultâneos
   - Feedback visual quando ativo

2. **Seleção de Arquivos**
   - Botão "Selecionar Arquivos" para browser padrão
   - Filtro automático para arquivos .xml
   - Limite de tamanho: 10MB por arquivo

3. **Gerenciamento de Arquivos**
   - Visualização de arquivos selecionados
   - Visualização de arquivos já enviados
   - Remoção individual de arquivos

4. **Validação**
   - Validação de tipo de arquivo (apenas XML)
   - Exibição de tamanho dos arquivos
   - Feedback de erros

## 🚀 Como Usar

### 1. No Frontend (React)

O componente já está integrado no `App.tsx`:

```tsx
<XMLUploadPanel
  onFilesSelected={handleFilesSelected}
  isProcessing={isProcessing}
  uploadedFiles={uploadedFiles}
  onRemoveFile={handleRemoveFile}
/>
```

### 2. Fluxo de Upload

```
┌─────────────────────────────────────────┐
│  1. Usuário arrasta ou seleciona XML    │
└─────────────┬───────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────┐
│  2. Arquivo é validado (tipo, tamanho)  │
└─────────────┬───────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────┐
│  3. Arquivo adicionado à lista visual   │
└─────────────┬───────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────┐
│  4. Usuário clica "Iniciar Processamento"
└─────────────┬───────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────┐
│  5. XMLs enviados para backend/Avalara  │
└─────────────────────────────────────────┘
```

### 3. Integrando com o Backend

Use o serviço `xmlService.ts` para processar os arquivos:

```typescript
import { readXMLFile, processXMLManual, detectXMLModelo } from './services/xmlService';

// Ler o arquivo
const content = await readXMLFile(file);

// Detectar modelo (55 ou 57)
const modelo = detectXMLModelo(content);

// Enviar para processamento
const result = await processXMLManual(content, file.name, modelo || '55');
```

## 📁 Arquivos Criados/Modificados

### Novos Arquivos

1. **hosting/src/components/XMLUploadPanel.tsx**
   - Componente React com upload drag & drop
   - Gerenciamento de lista de arquivos

2. **hosting/src/services/xmlService.ts**
   - `processXMLManual()` - Enviar para backend
   - `readXMLFile()` - Ler conteúdo do arquivo
   - `detectXMLModelo()` - Detectar tipo (55/57)
   - `isValidXML()` - Validar estrutura XML

### Arquivos Modificados

1. **hosting/src/App.tsx**
   - Importação do XMLUploadPanel
   - Estado para gerenciar arquivos selecionados
   - Função `handleFilesSelected()` para processar upload
   - Integração visual do componente

2. **hosting/src/App.css**
   - Estilos para zona de drag & drop
   - Estilos para lista de arquivos

## 🔧 Props do Componente

```typescript
interface XMLUploadPanelProps {
  // Callback quando arquivos são selecionados
  onFilesSelected: (files: File[]) => void;
  
  // Se o processamento está em andamento
  isProcessing?: boolean;
  
  // Lista de arquivos já enviados
  uploadedFiles?: XMLFile[];
  
  // Callback para remover arquivo
  onRemoveFile?: (fileId: string) => void;
}

interface XMLFile {
  id: string;
  name: string;
  size: number;
  modelo?: '55' | '57';  // Detectado automaticamente
  uploadedAt: Date;
}
```

## 🎨 Experiência Visual

### Estados

- **Padrão**: Zona cinza com ícone de upload
- **Hover**: Fundo azul claro, cursor pointer
- **Drag Active**: Borda azul, fundo azul claro
- **Com Arquivos**: Lista verde (selecionados), lista azul (enviados)

### Feedback Visual

- ✅ Arquivo adicionado: verde com ícone
- 📄 Arquivo no sistema: azul
- 🗑️ Botão de remoção em vermelho
- 💡 Dica informativa em amarelo

## 🔐 Segurança

### Validações

- ✅ Apenas arquivos .xml são aceitos
- ✅ Estrutura XML validada (DOMParser)
- ✅ Tamanho máximo: 10MB
- ✅ Tipos MIME verificados

### Backend (Próximo Passo)

```typescript
// Adicionar em functions/src/callables/processXMLManual.ts
export const processXMLManual = onCall(
  async (request) => {
    // 1. Validar autenticação (UID)
    // 2. Validar XML
    // 3. Enviar para Avalara
    // 4. Registrar log em Firestore
    // 5. Retornar status
  }
);
```

## 📊 Exemplos

### Exemplo 1: Upload Simples

```typescript
// Usuário seleciona 1 arquivo XML
// Componente automaticamente:
// - Lê o arquivo
// - Detecta modelo (55 ou 57)
// - Exibe na lista
// - Aguarda clique em "Iniciar Processamento"
```

### Exemplo 2: Upload Múltiplo

```typescript
// Usuário arrasta 3 arquivos XML
// Todos aparecem na lista verde
// Ao clicar executar, todos são enviados em sequência
```

## ⚠️ Limitações Atuais

1. **Tamanho**: Máximo 10MB por arquivo
2. **Tipo**: Apenas .xml (validado por extensão e MIME)
3. **Quantidade**: Sem limite, mas recomenda-se < 100 arquivos
4. **Modelo**: Detecção automática, pode ser overridden

## 🚦 Próximos Passos

1. [ ] Implementar upload real para Firebase Storage
2. [ ] Adicionar barra de progresso durante upload
3. [ ] Adicionar suporte a .zip com múltiplos XMLs
4. [ ] Implementar validação de duplos (mesma chave de acesso)
5. [ ] Adicionar modo batch processing
6. [ ] Adicionar retry automático para falhas

## 📞 Troubleshooting

### "XML parse error"
- Certifique-se que o arquivo é um XML válido
- Verifique com xmllint ou seu editor XML

### "Arquivo não selecionado"
- Verifique a extensão (.xml)
- O arquivo pode estar corrompido

### "Upload não funciona"
- Verificar console para erros
- Validar Firebase config
- Verificar Cloud Functions

## 📚 Referências

- [Componente: XMLUploadPanel.tsx](../components/XMLUploadPanel.tsx)
- [Serviço: xmlService.ts](../services/xmlService.ts)
- [Modificações: App.tsx](../App.tsx)
- [Estilos: App.css](../App.css)

---

**Criado em**: 26/01/2026  
**Versão**: 1.0.0  
**Status**: ✅ Pronto para uso
