# 🔑 Obtendo Credenciais Web do Firebase

Seu projeto Firebase é: **integrador-xml**

## 📋 Passo a Passo:

1. Acesse: https://console.firebase.google.com
2. Selecione projeto: **integrador-xml**
3. Clique em ⚙️ **Configurações** (canto superior direito)
4. Clique em **Configurações do Projeto**
5. Role para baixo até **Suas Aplicações**
6. Procure por um ícone Web (`</>`) ou clique em **Adicionar aplicação** → **Web**
7. Copie o bloco de código que aparece

Você verá algo assim:
```javascript
const firebaseConfig = {
  apiKey: "AIzaSyD1234567890...",
  authDomain: "integrador-xml.firebaseapp.com",
  projectId: "integrador-xml",
  storageBucket: "integrador-xml.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abc123def456"
};
```

## ✅ Depois, edite: `hosting/.env.local`

Cole isso (com seus valores):

```env
VITE_FIREBASE_PROJECT_ID=integrador-xml
VITE_FIREBASE_API_KEY=Cole_aqui_a_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=integrador-xml.firebaseapp.com
VITE_FIREBASE_STORAGE_BUCKET=integrador-xml.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=Cole_aqui_sender_id
VITE_FIREBASE_APP_ID=Cole_aqui_app_id

NODE_ENV=development
```

Depois me avisa quando atualizar! ✅
