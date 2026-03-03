<!-- Autenticação e Gestão de Usuários -->

# 🔐 Sistema de Autenticação e Gestão de Usuários

## Visão Geral

O sistema agora possui um completo sistema de autenticação com:

- ✅ Página de login segura (Email + Senha)
- ✅ Gestão de usuários por admin
- ✅ Sistema de roles (admin / user)
- ✅ Vinculação de clientes por usuário
- ✅ Isolamento de dados por cliente

---

## 🚀 Setup Inicial

### 1. Habilitars Firebase Authentication

No Firebase Console:

1. Vá para **Authentication** → **Sign-in method**
2. Habilite **Email/Password**
3. Salve as alterações

### 2. Criar Usuário Admin

Execute o script de setup:

```bash
# Installar dependências (se necessário)
npm install -g ts-node

# Com emuladores locais (recomendado para testes)
firebase emulators:start  # Em um terminal
npx ts-node setup-admin.ts  # Em outro terminal

# OU com Firebase production
npx ts-node setup-admin.ts --production
```

**Credenciais de Admin:**
- Email: `william.wfs.santos@hotmail.com`
- Senha: `Will@1710`
- Role: `admin`

### 3. Iniciar o Sistema

```bash
npm run dev
```

Acesse: `http://localhost:3000`

---

## 👤 Fluxos de Usuário

### Fluxo: Admin Criando Novo Usuário

1. **Login com admin**
   - Email: william.wfs.santos@hotmail.com
   - Senha: Will@1710

2. **Painel de Gestão**
   - Automaticamente redirecionado para "Gestão de Usuários e Clientes"
   - Abas: Usuários | Clientes

3. **Criar Novo Usuário (Aba Usuários)**
   - Nome Completo: ex. "João Silva"
   - Email: ex. "joao@empresa.com"
   - Senha: ex. "Senha123"
   - Confirmar Senha
   - Clique: "Criar Usuário"

4. **Vincular Cliente ao Usuário**
   - Tabela de "Usuários Existentes"
   - Botão "+ Cliente" no usuário
   - Selecionar clientes disponíveis
   - Clique: "Vincular"

### Fluxo: Admin Criando Novo Cliente

1. **Aba Clientes**

2. **Criar Novo Cliente**
   - Nome da Empresa: ex. "Empresa XYZ LTDA"
   - CNPJ (opcional): ex. "12.345.678/0001-90"
   - Descrição (opcional): ex. "Fornecedor de materiais"
   - Clique: "Criar Cliente"

3. **Visualizar Clientes**
   - Cards com informações do cliente
   - Lista de usuários vinculados

### Fluxo: Usuário Normal Login

1. **Página de Login**
   - Email e senha fornecidos pelo admin
   - Clique: "Entrar"

2. **Acesso ao Sistema Principal**
   - Vê apenas os clientes vinculados
   - Processa XMLs para os clientes permitidos

3. **Logout**
   - Botão "Sair" no canto superior direito

---

## 📋 Estrutura de Dados (Firestore)

### Collection: `users`

Documento: `{uid}`

```json
{
  "email": "usuario@empresa.com",
  "name": "João Silva",
  "role": "user",          // "admin" ou "user"
  "clientIds": ["client1", "client2"],
  "createdAt": Timestamp,
  "updatedAt": Timestamp
}
```

### Collection: `clients`

Documento: `{clientId}`

```json
{
  "name": "Empresa XYZ LTDA",
  "cnpj": "12.345.678/0001-90",
  "description": "Descrição opcional",
  "createdBy": "{uid_admin_que_criou}",
  "createdAt": Timestamp,
  "updatedAt": Timestamp
}
```

---

## 🔒 Segurança - Firestore Security Rules

As regras de segurança garantem:

- ✅ Apenas usuários autenticados podem ler/escrever
- ✅ Admins podem gerenciar todos os usuários
- ✅ Usuários normais podem ler apenas seus próprios dados
- ✅ Dados de clientes isolados por vinculação

**Aplicar Rules:**

```bash
firebase deploy --only firestore:rules
```

---

## 🛠️ Componentes React

### `Login.tsx`
- Página de login responsiva
- Validação de email/senha
- Exibição de erros em português
- Botão "Mostrar/Ocultar Senha"

### `AdminUserManagement.tsx`
- Painel completo de admin
- Duas abas: Usuários | Clientes
- Criar, editar, deletar usuários
- Vincular clientes aos usuários
- Criar e visualizar clientes

---

## 📱 Styles

- `styles/login.css` - Estilos da página de login
- `styles/admin.css` - Estilos do painel de admin
- Responsivo para mobile/tablet/desktop

---

## 🧪 Testando em QA (Emuladores Locais)

### Terminal 1 - Iniciar Emuladores

```bash
firebase emulators:start
```

Acesso:
- Emulator Suite: http://localhost:4000
- Auth Emulator: http://localhost:9099
- Firestore Emulator: http://localhost:8080

### Terminal 2 - Setup Admin

```bash
npx ts-node setup-admin.ts
```

### Terminal 3 - Start Dev

```bash
npm run dev
```

Acesse: http://localhost:3000

---

## 🚀 Deploy para Produção (Após QA)

**NÃO FAZER AINDA - Apenas quando aprovado**

```bash
npm run build

# Verificar regras antes
firebase deploy --dry-run

# Deploy final (se aprovado)
firebase deploy
```

---

## 🐛 Troubleshooting

### Erro: "Authentication não está habilitada"

**Solução:** Habilitar Email/Password no Firebase Console → Authentication

### Erro: "Credenciais inválidas"

**Solução:** 
- Verificar email/senha
- Garantir que o usuário foi criado com `setup-admin.ts`
- Checar em: Firebase Console → Authentication → Users

### Erro: "Perfil do usuário não encontrado"

**Solução:**
- Excluir usuário do Firebase Auth
- Reexecutar `setup-admin.ts`
- Ou criar manualmente no Firestore

### Usuário não consegue acessar clientes

**Solução:**
- No painel de admin, vincular cliente ao usuário
- Verificar em Firestore se `clientIds` contém o cliente
- Recarregar página (logout + login)

---

## 📚 Arquivos Principais

```
hosting/src/
├── components/
│   ├── Login.tsx                 # Página de login
│   └── AdminUserManagement.tsx   # Painel de admin
├── services/
│   └── authService.ts            # Serviço de autenticação
├── styles/
│   ├── login.css                 # Estilos de login
│   └── admin.css                 # Estilos de admin
├── types/
│   └── auth.ts                   # Tipos de autenticação
└── App.tsx                       # App com integração de auth
```

---

## 💡 Próximos Passos

1. ✅ Criar primeiro admin (William)
2. ✅ Testar login
3. ✅ Criar usuários de teste
4. ✅ Criar clientes de teste
5. ✅ Vincular clientes aos usuários
6. ✅ Testar isolamento de dados
7. ⏳ Deploy em QA (quando aprovado)
8. ⏳ Deploy em Produção (quando aprovado)

---

**Versão:** 1.0.0  
**Status:** ✅ Pronto para QA  
**Data:** 01/02/2026
