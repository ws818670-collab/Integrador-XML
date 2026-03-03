# 🚀 DEPLOY GUIDE: Correção de Login Automático

## 📋 Checklist Pre-Deploy

- [ ] Codebase compilado sem erros
- [ ] Testes locais passaram
- [ ] `.env` e credenciais Firebase prontos
- [ ] Git limpo (sem arquivos não commitados)
- [ ] Backup de segurança realizado

---

## 🔨 Etapa 1: Build Local (5 minutos)

### 1.1 Verificar TypeScript

```bash
# Functions
cd "c:\Meus-Projetos\Integrador XML NFE\functions"
npm run build

# Esperado: Sem erros
```

```bash
# Hosting
cd "..\hosting"
npm run build

# Esperado: "built in X.XXs" (alguns avisos são normais)
```

### 1.2 Verificar Dependências

```bash
# Functions
cd functions
npm list firebase-functions firebase-admin

# Esperado: Versões recentes

# Hosting
cd ../hosting
npm list firebase

# Esperado: Versão recente
```

---

## 🧪 Etapa 2: Teste Local (10 minutos)

### 2.1 Iniciar Emulator (Recomendado)

```bash
# Na raiz do projeto
firebase emulators:start

# Esperado:
# ✓ Emulator Suite is running
# Auth Emulator running at ...
# Firestore Emulator running at ...
```

### 2.2 Rodando em Desenvolvimento

**Terminal 1: Backend**
```bash
cd functions
npm start  # ou npm run watch
```

**Terminal 2: Frontend**
```bash
cd hosting
npm run dev
```

**Abrir Browser**
```
http://localhost:5174
```

### 2.3 Executar Testes Manuais

Ver arquivo: `TESTE-RAPIDO-LOGIN-AUTOMATICO.md`

```
✅ Test 1: Admin continua logado
✅ Test 2: Novo usuário pode fazer login
✅ Test 3: Email duplicado rejeitado
✅ Test 4: Validação de dados
```

---

## 🌐 Etapa 3: Deploy para Firebase (5 minutos)

### 3.1 Fazer Login no Firebase CLI

```bash
# Se já fez login, pule
firebase login

# Esperado: "Success!"
```

### 3.2 Selecionar Projeto

```bash
firebase use --add

# Selecionar seu projeto (ex: integrador-nfe-prod)
# Escolher alias (ex: production)
```

### 3.3 Fazer Deploy

```bash
# Na raiz do projeto
firebase deploy
```

**Esperado:**
```
✔ functions: uploaded 123 functions
✔ hosting: released web app
✔ All done!
```

**Se aparecer erro:**
- [ ] Verificar credenciais (firebase login)
- [ ] Verificar conexão de internet
- [ ] Fazer build novamente

### 3.4 Verificar Deploy

```bash
firebase functions:list
firebase hosting:channel:list

# Esperado: Listar funções e canais
```

---

## ✅ Etapa 4: Validação Pós-Deploy (10 minutos)

### 4.1 Testar Cloud Function

```bash
firebase functions:log --limit 10

# Esperado: Logs de funções
```

### 4.2 Testar Aplicação

```
1. Abrir https://seu-dominio-firebase.web.app
2. Fazer login como admin
3. Criar novo usuário (ver TESTE-RAPIDO-LOGIN-AUTOMATICO.md)
4. Verificar:
   - ✅ Admin continua logado
   - ✅ Mensagem de sucesso
   - ✅ Novo usuário na lista
```

### 4.3 Verificar Firestore

```bash
firebase firestore:list-indexes

# Esperado: Listar índices (pode estar vazio no início)
```

### 4.4 Monitorar Logs

```bash
firebase functions:log --follow

# Esperado: Ver logs em tempo real ao criar usuário
```

---

## 🔍 Etapa 5: Troubleshooting

### Problema: Deploy falha

**Erro**: `Cannot find module 'firebase-functions'`

**Solução**:
```bash
cd functions
npm install --save firebase-functions firebase-admin
npm run build
firebase deploy --only functions
```

---

### Problema: Cloud Function não aparece

**Erro**: `Function not found: createUserSecurely`

**Solução**:
```bash
# Verificar se está exportada
grep -r "export.*createUserSecurely" functions/src/

# Recompilar
cd functions
npm run build

# Verificar arquivo index.ts
cat functions/src/index.ts | grep createUserSecurely

# Se não estiver, adicionar a linha:
# export { createUserSecurely } from './callables/createUserSecurely';

# Deploy novamente
firebase deploy --only functions
```

---

### Problema: "Usuário não autenticado"

**Erro**: Ao chamar createUserSecurely no frontend

**Solução**:
1. Verificar que está logado como admin
2. Verificar que `functions` está corretamente importado:
   ```typescript
   import { httpsCallable } from 'firebase/functions';
   import { functions } from '../firebase-config';
   ```
3. Verificar que `firebase-config.ts` tem Firebase Functions inicializado

---

### Problema: "Apenas administradores podem criar usuários"

**Erro**: Mesmo sendo admin

**Solução**:
1. Verificar Firestore se usuário tem `role: 'admin'`:
   ```bash
   firebase firestore:get users/seu-uid
   ```
2. Se não tem role admin, atualizar manualmente:
   ```bash
   firebase firestore:set users/seu-uid --data '{"role":"admin"}'
   ```
3. Fazer logout e login novamente para carregar dados atualizados

---

### Problema: Email duplicado não é detectado

**Erro**: Mesmo email criado duas vezes

**Solução**:
1. Verificar que Cloud Function está atualizada:
   ```bash
   firebase functions:log | grep createUser
   ```
2. Se logs não aparecem, function pode não estar deployada
3. Recompilar e fazer deploy:
   ```bash
   cd functions && npm run build
   firebase deploy --only functions
   ```

---

## 📊 Verificação Final

### ✅ Checklist de Deploy

- [ ] Build das functions: ✅ Sem erros
- [ ] Build do hosting: ✅ Sem erros
- [ ] Deploy realizado: ✅ "All done!"
- [ ] Logs monitorados: ✅ Sem erros
- [ ] Teste 1 (admin logado): ✅ PASSOU
- [ ] Teste 2 (novo login): ✅ PASSOU
- [ ] Teste 3 (email duplicado): ✅ PASSOU
- [ ] Teste 4 (validação): ✅ PASSOU

### 📈 Métricas Esperadas

```
Deploy Time: ~2 minutos
Functions deployed: 1 (createUserSecurely)
Hosting files: ~60
Database operations: 1 read + 1 write por criação
Average response time: ~800ms
```

---

## 🔄 Rollback (Se Necessário)

Se algo der errado e precisar voltar:

```bash
# Opção 1: Deploy da versão anterior (se existe)
git log --oneline -n 10  # Ver histórico
git checkout <commit-anterior>
npm run build
firebase deploy

# Opção 2: Remover a função (recomendado)
# Editar functions/src/index.ts e remover:
# export { createUserSecurely } from './callables/createUserSecurely';
# Deletar arquivo
rm functions/src/callables/createUserSecurely.ts
# Recompilar
npm run build
firebase deploy --only functions
```

---

## 📚 Documentação Relacionada

- [CORRECAO-LOGIN-AUTOMATICO.md](CORRECAO-LOGIN-AUTOMATICO.md) - Explicação técnica
- [TESTE-RAPIDO-LOGIN-AUTOMATICO.md](TESTE-RAPIDO-LOGIN-AUTOMATICO.md) - Testes
- [ANALISE-TECNICA-LOGIN-AUTOMATICO.md](ANALISE-TECNICA-LOGIN-AUTOMATICO.md) - Análise detalhada

---

## 🎯 Próximos Passos

Após deploy bem-sucedido:

1. ✅ Notificar equipe que correção está em produção
2. ✅ Criar issue no GitHub/Jira: "Criação segura de usuários - Resolvido"
3. ✅ Atualizar documentação de usuários sobre novo comportamento
4. ✅ Monitorar logs por 24 horas para detectar problemas
5. ✅ Coletar feedback dos admins

---

## 📞 Suporte

Se precisar de ajuda:

1. Verificar logs: `firebase functions:log`
2. Verificar Firestore rules: `firebase firestore:indexes:list`
3. Verificar estado da aplicação: `firebase apps:list`
4. Contatar: [seu-email]

---

**Documento preparado em**: 2026-02-04  
**Status**: ✅ Pronto para deploy  
**Tempo estimado**: ~30 minutos
