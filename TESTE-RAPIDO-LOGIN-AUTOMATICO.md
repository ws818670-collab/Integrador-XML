# 🧪 TESTE RÁPIDO: Criação de Usuários

## Setup (2 minutos)

```bash
# 1. Build das funções
cd "c:\Meus-Projetos\Integrador XML NFE\functions"
npm run build

# 2. Build do frontend
cd "..\hosting"
npm run build

# 3. Deploy para Firebase
firebase deploy
```

## Teste Prático (5 minutos)

### ✅ Teste 1: Admin continua logado

**O que testar**: Ao criar um usuário, admin deve continuar logado

**Passos**:
1. Abrir: http://localhost:3000
2. Login:
   - Email: `admin@example.com`
   - Senha: `admin123`
3. Clicar ícone admin (canto superior)
4. Preencher formulário "Criar Novo Usuário":
   - Nome: `Teste User`
   - Email: `testeuser@example.com`
   - Senha: `123456`
   - Confirmar Senha: `123456`
5. Clicar "Criar Usuário"

**Resultado Esperado**:
- ✅ Admin ainda vê seu nome (canto superior)
- ✅ Mensagem verde: "✅ Usuário criado com sucesso!"
- ✅ Novo usuário aparece na lista
- ✅ Admin continua com acesso ao painel

**Resultado Errado** (não deveria acontecer):
- ❌ Admin foi desconectado
- ❌ App voltou para tela de login
- ❌ App trocou para a interface do novo usuário

---

### ✅ Teste 2: Novo usuário consegue fazer login

**O que testar**: O novo usuário consegue fazer login com suas credenciais

**Passos**:
1. Clicar "Logout" no canto superior direito
2. Você será redirecionado para página de login
3. Fazer login com novo usuário:
   - Email: `testeuser@example.com`
   - Senha: `123456`
4. Clicar "Entrar"

**Resultado Esperado**:
- ✅ Login bem-sucedido
- ✅ Interface mostra "testeuser" como usuário logado
- ✅ Acesso a funcionalidades normais

**Resultado Errado**:
- ❌ Erro de autenticação
- ❌ Email/senha rejeitados

---

### ✅ Teste 3: Email duplicado é rejeitado

**O que testar**: Não é possível criar dois usuários com mesmo email

**Passos**:
1. Login como admin novamente
2. Clicar ícone admin
3. Tentar criar novo usuário com email que já existe:
   - Email: `testeuser@example.com` (que já criamos)
   - Senha: `123456`
4. Clicar "Criar Usuário"

**Resultado Esperado**:
- ✅ Mensagem de erro: "Este email já está registrado"
- ✅ Admin continua logado
- ✅ Não há duplicação

**Resultado Errado**:
- ❌ Usuário foi criado duplicado
- ❌ Sem mensagem de erro

---

### ✅ Teste 4: Validação de dados

**O que testar**: Campos obrigatórios são validados

**Passos**:
1. Login como admin
2. Clicar ícone admin
3. Deixar campos em branco
4. Clicar "Criar Usuário"

**Resultado Esperado**:
- ✅ Mensagem: "Preencha todos os campos obrigatórios"
- ✅ Nenhum usuário é criado

**Passos alternativo** (senha curta):
1. Preencher:
   - Nome: `Teste`
   - Email: `teste@ex.com`
   - Senha: `123` (muito curta!)
   - Confirmar: `123`
2. Clicar "Criar Usuário"

**Resultado Esperado**:
- ✅ Mensagem de erro: "A senha deve ter pelo menos 6 caracteres"
- ✅ Admin continua logado

---

## 📊 Checklist de Teste

```
✅ Test 1: Admin continua logado após criar usuário
✅ Test 2: Novo usuário consegue fazer login
✅ Test 3: Email duplicado é rejeitado
✅ Test 4: Validação de campos obrigatórios
✅ Test 5: Novo usuário aparece na lista
✅ Test 6: Admin pode criar múltiplos usuários seguidos
```

---

## 🐛 Se algo der errado

### Erro: "Cloud Function not found"
```bash
# Recompilar e fazer deploy
cd functions
npm run build
firebase deploy --only functions
```

### Erro: "Usuário não autenticado"
- Verificar que você está logado como admin
- Fazer logout e login novamente

### Erro: "Firebase não está inicializado"
- Verificar arquivo `.env` com credenciais corretas
- Verificar que Firebase está rodando

---

## 📝 Logs para Verificação

Abrir console do navegador (F12):

**Esperado após criar usuário**:
```
✅ Usuário criado com sucesso!
uid: "xyz123abc..."
email: "testeuser@example.com"
```

**Não deveria aparecer**:
- ❌ "Desconectado"
- ❌ "currentUser mudou"
- ❌ Redirecionamento para login

---

## ⏱️ Tempo Total de Teste

- Setup: 2 min
- Teste 1: 1 min
- Teste 2: 1 min
- Teste 3: 1 min
- Teste 4: 1 min
- **Total: ~7 minutos**

---

**Status**: ✅ Pronto para teste  
**Data**: 2026-02-04
