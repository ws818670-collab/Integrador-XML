# 🔧 Configuração Firebase - Passo a Passo

## Problema Atual
❌ `Firebase: Error (auth/network-request-failed)`

**Causa**: As credenciais do Firebase no `.env.local` não estão configuradas corretamente.

---

## ✅ Como Configurar (5 minutos)

### 1️⃣ Acesse Firebase Console
```
Abra no navegador:
https://console.firebase.google.com
```

### 2️⃣ Crie ou Selecione um Projeto
- Clique em "Novo Projeto" ou selecione um existente
- Nome: `integrador-nfe` (ou qualquer nome)
- Clique em "Criar projeto"

### 3️⃣ Obtenha as Credenciais
No Firebase Console:
1. Clique em ⚙️ **Configurações** (canto superior direito)
2. Selecione **Configurações do Projeto**
3. Role para baixo até **Suas Aplicações**
4. Clique em **Aplicação Web** (ícone `</>`)
5. Copie as configurações

Você verá algo assim:
```javascript
const firebaseConfig = {
  apiKey: "AIzaSyD...",
  authDomain: "seu-projeto.firebaseapp.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcd1234",
};
```

### 4️⃣ Atualize o `.env.local`
Arquivo: `hosting/.env.local`

Substitua com seus valores:
```env
VITE_FIREBASE_PROJECT_ID=seu-projeto
VITE_FIREBASE_API_KEY=AIzaSyD...
VITE_FIREBASE_AUTH_DOMAIN=seu-projeto.firebaseapp.com
VITE_FIREBASE_STORAGE_BUCKET=seu-projeto.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcd1234

NODE_ENV=development
```

### 5️⃣ Habilite Authentication (Anônima)
No Firebase Console:
1. Clique em **Autenticação** (menu esquerdo)
2. Clique em **Primeiros passos**
3. Selecione **Anônima**
4. Ative a opção
5. Clique em **Salvar**

✅ Pronto!

### 6️⃣ Habilite Firestore
No Firebase Console:
1. Clique em **Firestore Database** (menu esquerdo)
2. Clique em **Criar banco de dados**
3. Selecione **Modo de teste** (para desenvolvimento)
4. Clique em **Criar**

### 7️⃣ Habilite Cloud Storage
No Firebase Console:
1. Clique em **Storage** (menu esquerdo)
2. Clique em **Começar**
3. Use as configurações padrão
4. Clique em **Criar**

### 8️⃣ Habilite Cloud Functions
No Firebase Console:
1. Clique em **Functions** (menu esquerdo)
2. Clique em **Começar**

---

## 🔐 Firestore Rules (Copie isto)

No Firebase Console → Firestore → Regras:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Autenticação obrigatória
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
    
    // Logs apenas por admin ou owner
    match /integration_logs/{document=**} {
      allow read, write: if request.auth != null;
      allow delete: if request.auth.token.admin == true;
    }
  }
}
```

---

## 🪣 Storage Rules

No Firebase Console → Storage → Regras:

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Autenticação obrigatória
    match /{allPaths=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

---

## ✅ Reinicie a Aplicação

```bash
# Pressione Ctrl+C no terminal
# Depois execute novamente:
npm run dev
```

Agora acesse: `http://localhost:5173`

---

## 🧪 Teste as Credenciais

Use essas credenciais para teste:
```
Client ID:     test-nfe-55
Client Secret: test-secret
Ambiente:      Sandbox
```

Você deve ver: ✅ **Modo teste ativado**

---

## ❌ Se Ainda Tiver Erro

### Erro: "Project ID mismatch"
- Verifique se `VITE_FIREBASE_PROJECT_ID` está correto

### Erro: "API Key not valid"
- Verifique se `VITE_FIREBASE_API_KEY` está correto
- Pode estar expirada - gere uma nova no Firebase Console

### Erro: "Auth disabled"
- Habilitou Authentication → Anônima? (passo 5)

### Erro: "Firestore permission denied"
- Verifique as regras de Firestore (copie do passo acima)

---

## 📚 Variáveis de Ambiente

```
.env.local (NUNCA commitar!)
├── VITE_FIREBASE_PROJECT_ID     ← ID do seu projeto
├── VITE_FIREBASE_API_KEY         ← Chave da API
├── VITE_FIREBASE_AUTH_DOMAIN     ← Domínio de autenticação
├── VITE_FIREBASE_STORAGE_BUCKET  ← Bucket de storage
├── VITE_FIREBASE_MESSAGING_SENDER_ID
└── VITE_FIREBASE_APP_ID
```

**⚠️ Nunca publique `.env.local`**

---

## 🚀 Próximos Passos

1. ✅ Configurar Firebase
2. ✅ Validar credenciais com "test-*"
3. ✅ Fazer upload de XML
4. ✅ Processar com Avalara

---

**Última atualização**: 28/01/2026

Se precisar de ajuda, consulte:
- Firebase Docs: https://firebase.google.com/docs
- Copilot Responder em Português conforme instruções
