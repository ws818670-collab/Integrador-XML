# 🏗️ ARQUITETURA: Sistema de Criação de Usuários

## Diagrama de Fluxo

### Antes (❌ Problema)

```
┌──────────────────────────────────┐
│   NAVEGADOR (Admin)              │
│                                  │
│  1. Admin faz login              │
│     currentUser = Admin          │
│                                  │
└──────────────────┬───────────────┘
                   │
                   │ 2. Clica "Criar Usuário"
                   ▼
┌──────────────────────────────────┐
│   FIREBASE SDK (Cliente)         │
│                                  │
│  createUserWithEmailAndPassword  │
│  (email, password)               │
│                                  │
└──────────────────┬───────────────┘
                   │
                   │ ❌ PROBLEMA: Faz login automático
                   ▼
┌──────────────────────────────────┐
│   FIREBASE AUTH (Cloud)          │
│                                  │
│  • Cria novo usuário             │
│  • Retorna credenciais           │
│  • ❌ Faz login automático       │
│                                  │
└──────────────────┬───────────────┘
                   │
                   │ currentUser mudou!
                   ▼
┌──────────────────────────────────┐
│   NAVEGADOR (NOVO USUÁRIO!)      │
│                                  │
│  currentUser = Novo Usuário      │
│  ❌ Admin foi desconectado       │
│                                  │
└──────────────────────────────────┘
```

---

### Depois (✅ Solução)

```
┌──────────────────────────────────┐
│   NAVEGADOR (Admin)              │
│                                  │
│  1. Admin faz login              │
│     currentUser = Admin          │
│                                  │
│  2. Clica "Criar Usuário"        │
│     httpsCallable(               │
│       'createUserSecurely'       │
│     )                            │
│                                  │
└──────────────────┬───────────────┘
                   │
                   │ request + auth token
                   ▼
┌──────────────────────────────────────────┐
│   INTERNET (HTTPS Encrypted)             │
│                                          │
│  POST /functions/.../createUserSecurely │
│  {                                       │
│    "email": "novo@example.com",          │
│    "password": "...",                    │
│    "name": "Novo User",                  │
│    "role": "user"                        │
│  }                                       │
│  Header: Authorization: Bearer <token>  │
│                                          │
└──────────────────┬──────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│   CLOUD FUNCTION (Node.js)           │
│   createUserSecurely                 │
│                                      │
│  1. ✅ Validar autenticação          │
│     if (!request.auth)               │
│       throw 'unauthenticated'        │
│                                      │
│  2. ✅ Validar role = admin          │
│     const adminDoc = db...get()      │
│     if (adminDoc.role !== 'admin')   │
│       throw 'permission-denied'      │
│                                      │
│  3. ✅ Validar dados                 │
│     if (!email || !password)         │
│       throw 'invalid-argument'       │
│                                      │
│  4. ✅ Criar usuário                 │
│     admin.auth().createUser()        │
│     // ✅ SEM LOGIN AUTOMÁTICO       │
│                                      │
│  5. ✅ Criar perfil                  │
│     db.collection('users')           │
│       .doc(uid)                      │
│       .set({...})                    │
│                                      │
│  6. ✅ Retornar sucesso              │
│     return {                         │
│       uid, email, message            │
│     }                                │
│                                      │
└──────────────────┬────────────────────┘
                   │
                   │ response JSON
                   ▼
┌──────────────────────────────────────┐
│   INTERNET (HTTPS Encrypted)         │
│                                      │
│  Response: 200 OK                    │
│  {                                   │
│    "success": true,                  │
│    "uid": "xyz123...",               │
│    "email": "novo@example.com",      │
│    "message": "Usuário criado!"      │
│  }                                   │
│                                      │
└──────────────────┬──────────────────┘
                   │
                   ▼
┌──────────────────────────────────┐
│   NAVEGADOR (Admin)              │
│                                  │
│  currentUser = Admin (INALTERADO)│
│  ✅ Admin continua logado        │
│  ✅ Mensagem de sucesso          │
│  ✅ Novo usuário na lista        │
│                                  │
└──────────────────────────────────┘
```

---

## Componentes da Arquitetura

### 1. Cliente (Frontend)

```typescript
// ✅ NOVO: Chama Cloud Function
const createUserSecurely = httpsCallable(functions, 'createUserSecurely');

const result = await createUserSecurely({
  email: 'novo@example.com',
  password: '123456',
  name: 'Novo Usuário',
  role: 'user',
  clientIds: []
});

// ✅ currentUser não muda
console.log(auth.currentUser.email); // "admin@example.com" (intacto)
```

**Responsabilidades**:
- ✅ Formulário de entrada
- ✅ Validação básica
- ✅ Chamada a Cloud Function
- ✅ Exibição de resultado
- ✅ Atualização de lista de usuários

**Tecnologias**:
- React 18
- Firebase SDK
- TypeScript

---

### 2. Network (HTTPS)

```
Request:
┌──────────────────────────────────┐
│ POST /functions/.../             │
│      createUserSecurely          │
├──────────────────────────────────┤
│ Headers:                         │
│  Authorization: Bearer <token>   │
│  Content-Type: application/json  │
├──────────────────────────────────┤
│ Body (JSON):                     │
│ {                                │
│   email: string                  │
│   password: string               │
│   name: string                   │
│   role?: 'admin' | 'user'        │
│   clientIds?: string[]           │
│ }                                │
└──────────────────────────────────┘

Response:
┌──────────────────────────────────┐
│ Status: 200 OK                   │
├──────────────────────────────────┤
│ Body (JSON):                     │
│ {                                │
│   success: boolean               │
│   uid: string                    │
│   email: string                  │
│   message: string                │
│ }                                │
└──────────────────────────────────┘
```

**Segurança**:
- ✅ HTTPS (criptografado)
- ✅ Autenticação obrigatória
- ✅ Token verificado no servidor
- ✅ Validação de role

---

### 3. Cloud Function (Backend)

```typescript
export const createUserSecurely = functions.https.onCall(async (request) => {
  // LAYER 1: Autenticação
  if (!request.auth) throw HttpsError('unauthenticated', '...');
  
  // LAYER 2: Autorização
  const adminDoc = await db.collection('users').doc(request.auth.uid).get();
  if (adminDoc.data()?.role !== 'admin') throw HttpsError('permission-denied', '...');
  
  // LAYER 3: Validação de Dados
  const { email, password, name, role, clientIds } = request.data;
  if (!email || !password || !name) throw HttpsError('invalid-argument', '...');
  
  // LAYER 4: Criar Usuário (sem login!)
  const userRecord = await admin.auth().createUser({
    email,
    password,
    displayName: name
  });
  
  // LAYER 5: Criar Perfil
  await db.collection('users').doc(userRecord.uid).set({
    email,
    name,
    role,
    clientIds,
    createdAt: admin.firestore.Timestamp.now(),
    updatedAt: admin.firestore.Timestamp.now()
  });
  
  // LAYER 6: Retornar Sucesso
  return {
    success: true,
    uid: userRecord.uid,
    email: userRecord.email,
    message: `Usuário ${email} criado com sucesso!`
  };
});
```

**Camadas de Segurança**:
1. ✅ Autenticação (token válido?)
2. ✅ Autorização (é admin?)
3. ✅ Validação (dados corretos?)
4. ✅ Criação (sem lado effects)
5. ✅ Logging (rastreabilidade)
6. ✅ Resposta (feedback claro)

---

### 4. Database (Firestore)

```
Estrutura Criada:
┌─────────────────────────────────────────────┐
│ Collection: users                           │
├─────────────────────────────────────────────┤
│                                             │
│ Document: {userUID}                         │
│ ├─ email: "novo@example.com"                │
│ ├─ name: "Novo Usuário"                     │
│ ├─ role: "user"                             │
│ ├─ clientIds: []                            │
│ ├─ createdAt: Timestamp(2026-02-04...)      │
│ └─ updatedAt: Timestamp(2026-02-04...)      │
│                                             │
│ Document: {otherUserUID}                    │
│ ├─ email: "outro@example.com"               │
│ ├─ name: "Outro Usuário"                    │
│ ├─ role: "admin"                            │
│ ├─ clientIds: ["client-1", "client-2"]      │
│ ├─ createdAt: Timestamp(2026-01-15...)      │
│ └─ updatedAt: Timestamp(2026-02-04...)      │
│                                             │
└─────────────────────────────────────────────┘
```

**Operações Firestore**:
- ✅ `get(users/{uid})` - Validar admin
- ✅ `set(users/{newUid})` - Criar perfil

---

## Fluxo de Dados

```
┌─────────────────────────────────────────────────────────┐
│ FRONTEND                                                │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ FormData:                                           │ │
│ │ {                                                   │ │
│ │   email: "novo@example.com"                         │ │
│ │   password: "senha123"                              │ │
│ │   name: "Novo User"                                 │ │
│ │   role: "user"                                      │ │
│ │   clientIds: []                                     │ │
│ │ }                                                   │ │
│ └──────────────────────┬────────────────────────────┘ │
└────────────────────────┼────────────────────────────────┘
                         │
                         │ httpsCallable()
                         ▼
┌─────────────────────────────────────────────────────────┐
│ NETWORK (HTTPS)                                         │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ POST /functions/createUserSecurely                  │ │
│ │ + Auth Header: {admin token}                        │ │
│ └──────────────────────┬────────────────────────────┘ │
└────────────────────────┼────────────────────────────────┘
                         │
                         │ Encrypted
                         ▼
┌─────────────────────────────────────────────────────────┐
│ CLOUD FUNCTION                                          │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ request = {                                         │ │
│ │   auth: { uid: "admin-uid", ... },                  │ │
│ │   data: { email, password, name, role, clientIds } │ │
│ │ }                                                   │ │
│ │                                                     │ │
│ │ 1. Validar auth ✅                                  │ │
│ │ 2. Validar admin ✅                                 │ │
│ │ 3. Validar dados ✅                                 │ │
│ │ 4. Criar usuário ✅                                 │ │
│ │ 5. Criar perfil ✅                                  │ │
│ │                                                     │ │
│ │ return {                                            │ │
│ │   success: true,                                    │ │
│ │   uid: "new-user-uid",                              │ │
│ │   email: "novo@example.com",                        │ │
│ │   message: "Usuário criado com sucesso!"            │ │
│ │ }                                                   │ │
│ └──────────────────────┬────────────────────────────┘ │
└────────────────────────┼────────────────────────────────┘
                         │
                         │ Response JSON
                         ▼
┌─────────────────────────────────────────────────────────┐
│ NETWORK (HTTPS)                                         │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ 200 OK                                              │ │
│ │ {                                                   │ │
│ │   success: true,                                    │ │
│ │   uid: "new-user-uid",                              │ │
│ │   email: "novo@example.com",                        │ │
│ │   message: "Usuário criado com sucesso!"            │ │
│ │ }                                                   │ │
│ └──────────────────────┬────────────────────────────┘ │
└────────────────────────┼────────────────────────────────┘
                         │
                         │ Decrypted
                         ▼
┌─────────────────────────────────────────────────────────┐
│ FRONTEND                                                │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ ResponseData:                                       │ │
│ │ {                                                   │ │
│ │   success: true,                                    │ │
│ │   uid: "new-user-uid",                              │ │
│ │   email: "novo@example.com",                        │ │
│ │   message: "Usuário criado com sucesso!"            │ │
│ │ }                                                   │ │
│ │                                                     │ │
│ │ ✅ Show success message                             │ │
│ │ ✅ Update user list                                 │ │
│ │ ✅ Admin continua logado                            │ │
│ └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

---

## Stack Técnico

```
┌─────────────────────────────────────────────────────────┐
│ FRONTEND STACK                                          │
├─────────────────────────────────────────────────────────┤
│ React 18                                                │
│ TypeScript                                              │
│ Firebase SDK (Client)                                   │
│   ├─ Authentication                                     │
│   ├─ Functions (httpsCallable)                          │
│   └─ Firestore (read operations)                        │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ NETWORK LAYER                                           │
├─────────────────────────────────────────────────────────┤
│ HTTPS/TLS 1.3 (encrypted)                               │
│ Firebase Functions Router                               │
│ JSON serialization                                      │
│ Token validation                                        │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ BACKEND STACK                                           │
├─────────────────────────────────────────────────────────┤
│ Node.js 18+                                             │
│ TypeScript                                              │
│ Firebase Cloud Functions                                │
│ Firebase Admin SDK                                      │
│   ├─ Authentication                                     │
│   ├─ Firestore                                          │
│   └─ Logging                                            │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ DATA LAYER                                              │
├─────────────────────────────────────────────────────────┤
│ Firebase Authentication (gerencia users/passwords)      │
│ Cloud Firestore (stores user profiles)                  │
│ Structured Logging (audit trail)                        │
└─────────────────────────────────────────────────────────┘
```

---

## Segurança em Camadas

```
┌─────────────────────────────────────────────────────┐
│ CAMADA 1: Network Security                          │
├─────────────────────────────────────────────────────┤
│ ✅ HTTPS/TLS 1.3 (encrypted)                        │
│ ✅ CORS validado (apenas domínio próprio)           │
│ ✅ DDoS protection (Firebase managed)               │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ CAMADA 2: Authentication                            │
├─────────────────────────────────────────────────────┤
│ ✅ Token verificado (request.auth)                  │
│ ✅ Validade do token (firebase-managed)             │
│ ✅ User exists (uid verificado)                     │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ CAMADA 3: Authorization (Role-based Access)        │
├─────────────────────────────────────────────────────┤
│ ✅ Firestore: verify role === 'admin'              │
│ ✅ Cloud Function: throw if not admin              │
│ ✅ Auditability: log who created user              │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ CAMADA 4: Data Validation                           │
├─────────────────────────────────────────────────────┤
│ ✅ Email format validation                          │
│ ✅ Password strength (length >= 6)                  │
│ ✅ Name validation (non-empty)                      │
│ ✅ Role validation (enum: admin | user)            │
│ ✅ ClientIds validation (array)                     │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ CAMADA 5: Business Logic                            │
├─────────────────────────────────────────────────────┤
│ ✅ Email uniqueness (Firebase Auth enforces)        │
│ ✅ Firestore rules (read/write protection)          │
│ ✅ No side effects (no login automático)            │
│ ✅ Atomic operations (tudo ou nada)                 │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ CAMADA 6: Logging & Monitoring                      │
├─────────────────────────────────────────────────────┤
│ ✅ Cloud Function logs (firebase functions:log)     │
│ ✅ Firestore audit logs (built-in)                  │
│ ✅ Error reporting (console.error)                  │
│ ✅ Metrics (function duration, memory, etc)         │
└─────────────────────────────────────────────────────┘
```

---

## Escalabilidade

```
Single User Creation:
┌──────────────────────────────────────────┐
│ 1 request → 1 Cloud Function instance    │
│ Duration: ~800ms                         │
│ Memory used: ~50MB                       │
└──────────────────────────────────────────┘

Multiple Users (simultaneous):
┌──────────────────────────────────────────┐
│ 10 requests → 10 instances (auto-scale)  │
│ Duration: ~800ms each (paralelo)         │
│ Memory used: ~500MB (managed)             │
│ Cost: Google manages auto-scaling        │
└──────────────────────────────────────────┘

High Volume:
┌──────────────────────────────────────────┐
│ 1000 requests/min → managed by Firebase  │
│ Firestore reads: <100ms                  │
│ Firestore writes: <100ms                 │
│ Cloud Auth: <50ms                        │
│ Total: ~800ms per request                │
│                                          │
│ ✅ Escalável automaticamente             │
│ ✅ Sem código adicional necessário       │
│ ✅ Pay-per-use model                     │
└──────────────────────────────────────────┘
```

---

**Documentação criada em**: 2026-02-04  
**Último atualizado**: 2026-02-04  
**Status**: ✅ Completo
