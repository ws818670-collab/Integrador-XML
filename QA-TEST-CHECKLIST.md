<!-- Guia Rápido de Testes QA - Autenticação -->

# 🧪 Guia Rápido de Testes - Sistema de Login

## 📋 Checklist de Testes

Este documento guia você através de todos os testes necessários para validar o sistema de autenticação em QA.

---

## ✅ TESTE 1: Setup Inicial

### Objetivo
Verificar se o usuário admin foi criado corretamente no Firebase.

### Passos

1. **Verificar no Firebase Console**
   - Vá para: `Firebase Console → Authentication → Users`
   - Procure por: `william.wfs.santos@hotmail.com`
   - ✓ Deve estar com status ativo

2. **Verificar Perfil no Firestore**
   - Vá para: `Firestore Database → Collection: users`
   - Procure pelo documento do UID do usuário
   - ✓ Deve ter: `role: "admin"`, `name: "William"`

3. **Resultado Esperado**
   - ✅ Usuário visível em Authentication
   - ✅ Perfil criado em Firestore com role admin

---

## ✅ TESTE 2: Login com Credenciais Admin

### Objetivo
Validar que um admin pode fazer login e acessar o painel de gestão.

### Passos

1. **Abrir aplicação**
   ```bash
   npm run dev
   # Acesse: http://localhost:3000
   ```

2. **Fazer login**
   - Email: `william.wfs.santos@hotmail.com`
   - Senha: `Will@1710`
   - Clique: "Entrar"

3. **Verificar redirecionamento**
   - ✓ Deve ir para painel de admin
   - ✓ Título: "🔐 Gestão de Usuários e Clientes"

4. **Resultado Esperado**
   - ✅ Login bem-sucedido
   - ✅ Redirecionado para AdminUserManagement
   - ✅ Abas visíveis: "👥 Usuários" e "🏢 Clientes"

---

## ✅ TESTE 3: Criar Novo Usuário

### Objetivo
Verificar que o admin pode criar novos usuários normais.

### Passos

1. **Na aba "👥 Usuários"**

2. **Preencher formulário "Criar Novo Usuário"**
   - Nome: `João Silva`
   - Email: `joao@teste.com`
   - Senha: `Teste123`
   - Confirmar Senha: `Teste123`
   - Clique: "Criar Usuário"

3. **Verificar resposta**
   - ✓ Alerta de sucesso: "Usuário João Silva criado com sucesso!"
   - ✓ Tabela atualizada com novo usuário

4. **Verificar em Firebase**
   - Firestore: `Collection users → Novo documento`
   - ✓ Email, nome e role "user" corretos
   - ✓ `clientIds: []` (vazio)

5. **Resultado Esperado**
   - ✅ Usuário criado em Firebase Auth
   - ✅ Perfil criado em Firestore
   - ✅ Aparece na tabela de usuários

---

## ✅ TESTE 4: Criar Novo Cliente

### Objetivo
Verificar que o admin pode criar clientes.

### Passos

1. **Clique na aba "🏢 Clientes"**

2. **Preencher formulário "Criar Novo Cliente"**
   - Nome: `Empresa ABC LTDA`
   - CNPJ: `12.345.678/0001-90`
   - Descrição: `Fornecedor de serviços`
   - Clique: "Criar Cliente"

3. **Verificar resposta**
   - ✓ Alerta: "Cliente Empresa ABC LTDA criado com sucesso!"

4. **Criar mais um cliente para testes**
   - Nome: `Empresa XYZ LTDA`
   - CNPJ: `98.765.432/0001-10`

5. **Verificar em Firebase**
   - Firestore: `Collection clients`
   - ✓ Documentos criados com nome, CNPJ, createdBy

6. **Resultado Esperado**
   - ✅ Clientes aparecem em cards na aba Clientes
   - ✅ Informações corretas exibidas
   - ✅ "Usuários vinculados: Nenhum usuário"

---

## ✅ TESTE 5: Vincular Cliente a Usuário

### Objetivo
Verificar que o admin pode vincular clientes aos usuários.

### Passos

1. **Volte à aba "👥 Usuários"**

2. **Localize o usuário "João Silva"**
   - Procure na tabela

3. **Clique no botão "+ Cliente"**
   - Modal deve aparecer com lista de clientes

4. **Selecionar cliente**
   - Clique em "Empresa ABC LTDA"
   - Deve mudar para status "✓ Vinculado"

5. **Verificar vinculação**
   - Tabela deve atualizar
   - Coluna "Clientes" do João agora mostra: "Empresa ABC LTDA"
   - Com botão "×" para remover vínculo

6. **Vincular segundo cliente**
   - Clique "+ Cliente" novamente
   - Selecione "Empresa XYZ LTDA"

7. **Verificar em Firebase**
   - Firestore: `Collection users → João (UID)`
   - ✓ `clientIds: ["cliente1_id", "cliente2_id"]`

8. **Resultado Esperado**
   - ✅ Cliente vinculado corretamente
   - ✅ Aparece na tabela
   - ✅ Refletido no Firestore

---

## ✅ TESTE 6: Login com Usuário Normal

### Objetivo
Verificar que um usuário normal consegue fazer login e VER a aplicação principal (não o painel de admin).

### Passos

1. **Clique em "Sair"** (fazer logout do admin)

2. **Página de login deve aparecer**

3. **Fazer login com João**
   - Email: `joao@teste.com`
   - Senha: `Teste123`
   - Clique: "Entrar"

4. **Verificar redirecionamento**
   - ✓ NÃO deve ir para AdminUserManagement
   - ✓ DEVE ir para aplicação principal
   - ✓ Header mostra: "🔌 Integrador Fiscal"
   - ✓ Contém: Formulário de Credenciais, Painel de Execução, Upload de XML

5. **Verificar dados do usuário**
   - Canto superior direito: Email "joao@teste.com"
   - Botão "Sair"

6. **Resultado Esperado**
   - ✅ Login bem-sucedido com usuário normal
   - ✅ Redirecionado para aplicação, não para admin
   - ✅ Pode processar XMLs

---

## ✅ TESTE 7: Remover Vínculo de Cliente

### Objetivo
Verificar que o admin pode remover vínculo de cliente.

### Passos

1. **Fazer logout de João**
   - Clique "Sair"

2. **Fazer login com admin novamente**
   - Email: `william.wfs.santos@hotmail.com`
   - Senha: `Will@1710`

3. **Aba "👥 Usuários"**

4. **Localize "João Silva"**
   - Veja a coluna "Clientes"
   - Deve mostrar dois clientes

5. **Remover um cliente**
   - Passe o mouse sobre um cliente vinculado
   - Clique no botão "×"

6. **Verificar remoção**
   - Alerta de sucesso
   - Tabela atualiza
   - Cliente removido da lista

7. **Resultado Esperado**
   - ✅ Vínculo removido corretamente
   - ✅ Refletido na tabela
   - ✅ Refletido no Firestore

---

## ✅ TESTE 8: Deletar Usuário

### Objetivo
Verificar que o admin pode deletar usuários.

### Passos

1. **Admin logado em "👥 Usuários"**

2. **Criar usuário de teste para deletar**
   - Nome: `Usuário Teste`
   - Email: `teste@delete.com`
   - Senha: `Delete123`

3. **Localize o usuário na tabela**

4. **Clique "Deletar"**
   - Confirmação deve aparecer
   - Clique "Confirmar"

5. **Verificar deleção**
   - ✓ Alerta de sucesso
   - ✓ Usuário desaparece da tabela

6. **Verificar em Firebase**
   - Firestore: `Collection users`
   - ✓ Documento deletado

7. **Resultado Esperado**
   - ✅ Usuário deletado do Firestore
   - ✅ Desaparece da tabela

---

## ✅ TESTE 9: Isolamento de Dados

### Objetivo
Verificar que usuários normais só acessam seus clientes (não implementado ainda - apenas confirmar que é preparado).

### Status
- ⏳ Funcionalidade preparada
- ✓ Será implementada quando necessário
- ✓ Security Rules já protegem os dados

---

## ✅ TESTE 10: Logout

### Objetivo
Verificar que o logout funciona corretamente.

### Passos

1. **Estando logado (qualquer role)**

2. **Clique "Sair"** (no canto superior direito)

3. **Verificar**
   - ✓ Redirecionado para página de login
   - ✓ Estado limpo (não mostra dados anteriores)

4. **Tentar acessar URL diretamente**
   - http://localhost:3000
   - ✓ Deve redirecionar para login
   - ✓ Não permite acesso sem autenticação

5. **Resultado Esperado**
   - ✅ Logout bem-sucedido
   - ✅ Proteção de rotas funcionando

---

## 🔍 Testes de Validação de Formulário

### Validação de Login

| Campo | Teste | Resultado |
|-------|-------|-----------|
| Email inválido | Tentar com "abc" | ❌ Erro: "Email inválido" |
| Email vazio | Deixar em branco | ❌ Botão desabilitado |
| Senha vazia | Deixar em branco | ❌ Botão desabilitado |
| Senha errada | Usar "WrongPassword" | ❌ Erro: "Senha incorreta" |
| Email inexistente | Usar "notfound@test.com" | ❌ Erro: "Usuário não encontrado" |

### Validação de Criação de Usuário

| Campo | Teste | Resultado |
|-------|-------|-----------|
| Senhas não conferem | Preencher diferentes | ❌ Erro: "As senhas não conferem" |
| Email já usado | Usar email existente | ❌ Erro: "Email já está em uso" |
| Senha fraca | Usar "<6 caracteres" | ❌ Erro: "Senha muito fraca" |

---

## 📊 Matriz de Testes - Resumo

| # | Teste | Admin | User Normal | ✅ Esperado |
|---|-------|-------|-------------|-----------|
| 1 | Setup Inicial | - | - | ✅ Admin criado |
| 2 | Login Admin | ✅ | ✗ | ✅ → AdminPanel |
| 3 | Criar Usuário | ✅ | ✗ | ✅ Usuário criado |
| 4 | Criar Cliente | ✅ | ✗ | ✅ Cliente criado |
| 5 | Vincular Cliente | ✅ | ✗ | ✅ Vinculado |
| 6 | Login User Normal | ✓ | ✅ | ✅ → App Principal |
| 7 | Remover Vínculo | ✅ | ✗ | ✅ Desvinculado |
| 8 | Deletar Usuário | ✅ | ✗ | ✅ Usuário deletado |
| 9 | Isolamento Dados | - | - | ⏳ Preparado |
| 10 | Logout | ✅ | ✅ | ✅ → Login |

---

## 🐛 Se Algo Não Funcionar

### Erro: "Credenciais inválidas" no login

```bash
# Verificar se está conectado ao emulador
firebase emulators:start

# Reexecutar setup
npx ts-node setup-admin.ts

# Limpar cache do navegador
# Ctrl+Shift+Delete → Limpar cookies/cache
```

### Erro: "Perfil não encontrado"

```bash
# Verificar em Firestore Console → users
# Se vazio, reexecutar setup

npx ts-node setup-admin.ts
```

### Usuário criado mas não consegue fazer login

```bash
# Verificar em Firebase Console:
# 1. Authentication → Users (deve estar lá)
# 2. Firestore → users collection (deve ter documento)

# Se faltando, verificar logs do setup-admin.ts
```

---

## ✅ Critérios de Aprovação

Para passar em QA, todos os testes devem passar:

- ✅ Teste 1-10 executados com sucesso
- ✅ Nenhum erro em console.log
- ✅ Validações de formulário funcionando
- ✅ Firestore atualizado corretamente
- ✅ Logout e proteção de rotas funcionando

---

## 📝 Notas Finais

- **Não fazer deploy para produção** até todos os testes passarem
- **Usar emuladores locais** para testes (firebase emulators:start)
- **Teste em múltiplos navegadores** (Chrome, Firefox, Safari)
- **Teste em mobile** (ou use DevTools)
- **Limpar cache** entre testes se necessário

---

**Status QA:** 🟡 Pronto para Testes  
**Data:** 01/02/2026  
**Próximo Passo:** Executar testes acima
