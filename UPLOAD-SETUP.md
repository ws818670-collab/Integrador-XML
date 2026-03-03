# 🚀 Configuração - Upload de XMLs

## ⚙️ Setup Necessário

### 1. Variáveis de Ambiente

Crie um arquivo `.env.local` no diretório `hosting/`:

```bash
# Firebase Configuration
VITE_FIREBASE_API_KEY=sua_api_key_aqui
VITE_FIREBASE_AUTH_DOMAIN=seu_projeto.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=seu_projeto_id
VITE_FIREBASE_STORAGE_BUCKET=seu_projeto.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=seu_sender_id
VITE_FIREBASE_APP_ID=seu_app_id
```

### 2. Instalação de Dependências

Certifique-se que o Firebase está instalado no `hosting/`:

```bash
cd hosting
npm install firebase
```

### 3. Backend - Cloud Function

Se você ainda não tem a Cloud Function `processXMLManual`, crie em:

**Arquivo**: `functions/src/callables/processXMLManual.ts`

```bash
# Copie o exemplo
cp functions/src/callables/processXMLManual.example.ts functions/src/callables/processXMLManual.ts

# Atualize o index.ts para exportar
```

Adicione ao `functions/src/index.ts`:

```typescript
import { processXMLManual } from './callables/processXMLManual';

export const processXMLManual = processXMLManual;
```

### 4. Regras de Segurança - Firestore

Adicione ao `firestore.rules`:

```firestore
match /integration_logs/{uid}/{document=**} {
  allow read, write: if request.auth.uid == uid;
  allow delete: if request.auth.token.admin == true;
}
```

### 5. Regras de Segurança - Storage

Adicione ao `storage.rules`:

```
match /users/{uid}/xmls/{allPaths=**} {
  allow read, write: if request.auth.uid == uid;
}
```

## 🧪 Testando Localmente

### 1. Iniciar Emuladores

```bash
npm run firebase:emulate
```

Ou manualmente:

```bash
firebase emulators:start
```

### 2. Testar Upload

```bash
# Terminal 1: Backend
cd functions
npm run build
npm run dev

# Terminal 2: Frontend
cd hosting
npm run dev
```

Acesse: `http://localhost:5173`

### 3. Enviar XML de Teste

```bash
# Criar XML de teste simples
cat > test.xml << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<NFe>
  <infNFe Id="NFe12345678901234567890123456789012345678901234">
    <ide>
      <versao>5.0</versao>
      <mod>55</mod>
    </ide>
  </infNFe>
</NFe>
EOF

# Colocar no componente de upload e clicar em "Selecionar Arquivos"
```

## 🔍 Troubleshooting

### "Erro: Firebase não está inicializado"

**Solução**: Verifique se `firebase-config.ts` está importado corretamente:

```typescript
import { functions } from './firebase-config';
```

### "XMLUploadPanel não aparece"

**Solução**: Certifique-se de que está importado no `App.tsx`:

```typescript
import { XMLUploadPanel } from './components/XMLUploadPanel';
```

### "Erro 401 ao processar"

**Solução**: Você precisa estar autenticado. Implemente login primeiro.

### "Arquivo não é aceito"

**Solução**: Verifique:
- Extensão é `.xml` (não `.txt` ou outros)
- Arquivo não está corrompido
- Tamanho < 10MB

## 📊 Fluxo Completo

```mermaid
graph TD
    A[Usuário arrasta XML] --> B{Validação}
    B -->|OK| C[Arquivo adicionado à lista]
    B -->|Erro| D[Alert de erro]
    C --> E[Usuário clica Iniciar]
    E --> F[Frontend envia para Cloud Function]
    F --> G{Backend processa}
    G -->|OK| H[XML → JSON]
    H --> I[Integração com Avalara]
    I --> J[Log em Firestore]
    J --> K[Retorna sucesso]
    G -->|Erro| L[Registra falha]
    L --> M[Retorna erro]
    K --> N[UI exibe status]
    M --> N
```

## 📈 Monitorar em Produção

### Ver Logs

```bash
firebase functions:log
```

### Ver Firestore

```bash
firebase firestore:inspect
```

### Ver Erros

Console do navegador → F12 → Console ou Network

## 🎯 Checklist de Deploy

- [ ] `.env.local` configurado com valores reais
- [ ] Firebase project criado e vinculado
- [ ] Cloud Function `processXMLManual` implementada
- [ ] Firestore rules atualizadas
- [ ] Storage rules atualizadas
- [ ] Testes locais passando
- [ ] `firebase deploy` sem erros

```bash
# Deploy completo
npm run build
firebase deploy
```

## 📚 Arquivos Relacionados

- [XMLUploadPanel.tsx](../hosting/src/components/XMLUploadPanel.tsx)
- [xmlService.ts](../hosting/src/services/xmlService.ts)
- [processXMLManual.example.ts](../functions/src/callables/processXMLManual.example.ts)
- [XML-UPLOAD-GUIDE.md](../hosting/XML-UPLOAD-GUIDE.md)

---

**Última atualização**: 26/01/2026  
**Status**: ✅ Pronto para configuração
