<!-- Dicas Úteis e Troubleshooting -->

# 💡 Dicas Úteis - Sistema de Login

## ⚡ Atalhos Rápidos

### Iniciar Tudo (3 terminais)

**Terminal 1:**
```bash
firebase emulators:start
```

**Terminal 2:**
```bash
npx ts-node setup-admin.ts
```

**Terminal 3:**
```bash
cd hosting && npm run dev
```

**Navegador:**
```
http://localhost:3000
```

---

## 🔐 Credenciais de Teste

### Admin
```
Email:    william.wfs.santos@hotmail.com
Senha:    Will@1710
Role:     admin
Acesso:   Painel de gestão
```

### User de Teste (criar no painel)
```
Email:    teste@qa.com
Senha:    Teste123
Role:     user
Acesso:   App principal
```

---

## 🧪 Testes Rápidos (2 min)

```
1. Login admin
   └─ Deve ir para painel

2. Criar usuário
   └─ Nome: Teste User
   └─ Email: teste@qa.com
   └─ Senha: Teste123

3. Criar cliente
   └─ Nome: Empresa Teste
   └─ CNPJ: 11.222.333/0001-44

4. Vincular
   └─ Admin → Usuários → "+ Cliente"
   └─ Selecionar cliente

5. Login user normal
   └─ Email: teste@qa.com
   └─ Senha: Teste123
   └─ Deve ir para app (não admin)

6. Logout
   └─ Clique "Sair"
   └─ Deve voltar para login
```

---

## 🐛 Problemas Comuns e Soluções

### "Erro: Emulator não conecta"

**Problema:** Porta 4000 em uso

**Solução (Windows CMD):**
```bash
netstat -ano | findstr :4000
taskkill /PID <PID> /F
firebase emulators:start
```

---

### "Erro: Admin não foi criado"

**Problema:** setup-admin.ts não rodou corretamente

**Solução:**
1. Verificar se emulator está rodando (firebase emulators:start)
2. Verificar arquivo `account service key.json` existe
3. Reexecutar setup
```bash
npx ts-node setup-admin.ts
```

---

### "Erro: 'auth' não declarado"

**Problema:** Falta import de auth

**Solução:** Verificar import em auth.ts:
```typescript
import { auth } from '../firebase-config';
```

---

### "Erro: Página branca ao abrir"

**Problema:** App não carregou

**Solução:**
1. Verificar console (F12)
2. Recarregar página (F5)
3. Limpar cache (Ctrl+Shift+Delete)
4. Verificar se npm run dev está rodando

---

### "Login não funciona"

**Problema:** Credenciais inválidas

**Solução:**
1. Verificar Firestore (abrir Emulator Suite em http://localhost:4000)
2. Procurar collection `users`
3. Procurar documento com uid
4. Verificar se email e senha estão corretos
5. Se não achar, reexecutar setup-admin.ts

---

### "Usuário criado mas não consegue fazer login"

**Problema:** Usuário criado mas perfil não está em Firestore

**Solução:**
1. Ir para Firebase Console → Authentication
2. Verificar se usuário está lá
3. Ir para Firestore → Collection users
4. Procurar documento com uid
5. Se não achar, o usuário foi criado em Auth mas não em Firestore
6. Deletar e recriar via painel admin

---

### "Não consegue vincular cliente"

**Problema:** Cliente não aparece na modal

**Solução:**
1. Verificar se cliente foi criado (Aba Clientes)
2. Verificar Firestore → Collection clients
3. Procurar cliente criado
4. Se não achar, recriar cliente

---

## 📝 Checklist de Deploy (Depois de QA)

Antes de fazer `firebase deploy`:

- ✅ Todos os 10 testes passando
- ✅ Nenhum erro em console
- ✅ Validações funcionando
- ✅ Firestore atualizado
- ✅ Security Rules aplicadas
- ✅ Setup-admin rodou sem erros
- ✅ Múltiplos navegadores testados
- ✅ Mobile testado
- ✅ Logout funciona
- ✅ Redirecionamentos corretos

---

## 🎯 Macetes Úteis

### Reexecutar Admin Setup Rapidamente
```bash
# Matrar node processes
taskkill /F /IM node.exe

# Limpar e reexecutar
npx ts-node setup-admin.ts
```

### Limpar Cache do Navegador (DevTools)
```
F12 → Application → Clear All
```

### Ver Logs do Firebase
```bash
firebase functions:log
```

### Testar Security Rules Offline
```bash
firebase emulators:start --only firestore
```

### Parar Todos os Emuladores
```bash
Ctrl+C nos terminais
```

---

## 📊 Métricas de Sucesso

| Item | Esperado |
|------|----------|
| Login page loads | < 2s |
| Login works | < 3s |
| User creation | < 5s |
| Client creation | < 3s |
| Vinculação | < 2s |
| Logout | < 1s |
| Admin panel renders | < 2s |

---

## 🔍 Verificar Firestore Localmente

1. Abrir http://localhost:4000 (Emulator Suite)
2. Clicar em "Firestore"
3. Verificar collections:
   - `users` - Deve ter usuários
   - `clients` - Deve ter clientes

---

## 🔐 Verificar Security Rules

1. Emulator Suite
2. Firestore
3. Rules tab
4. Deve mostrar rules aplicadas

---

## 📱 Testar Responsividade

### Chrome DevTools
```
F12 → Device Toolbar (Ctrl+Shift+M)
```

### Testado em:
- ✅ Desktop (1920x1080)
- ✅ Tablet (768x1024)
- ✅ Mobile (375x667)

---

## 🎓 Se Quiser Entender Mais

### Firebase Authentication
```
https://firebase.google.com/docs/auth
```

### Firestore Security Rules
```
https://firebase.google.com/docs/firestore/security/start
```

### React Hooks
```
https://react.dev/reference/react
```

### TypeScript
```
https://www.typescriptlang.org/docs
```

---

## 🚀 Performance Tips

### Evitar Re-renders Desnecessários
- ✅ Usar `useCallback` para funções
- ✅ Usar `useMemo` para cálculos pesados
- ✅ Limitar listeners de autenticação

### Otimizar Firestore Queries
- ✅ Usar índices (preparado)
- ✅ Limitar documentos retornados
- ✅ Usar filtros no cliente se possível

---

## 📋 Comandos Úteis

```bash
# Limpar node_modules
rm -r node_modules
npm install

# Rebuild
npm run build

# Formato código
npm run format

# Lint
npm run lint

# Limpar emuladores
firebase emulators:start --only firestore,auth
```

---

## 💾 Backup de Dados (QA)

Dados estão no emulator local:
- ✅ Não salva em produção
- ✅ Limpa quando emulator fecha
- ✅ Perfeito para testes

Para produção:
- Use Firebase Console
- Fazer backup manual se necessário

---

## 🎯 Próximas Fases (Depois de QA)

- [ ] Resetar senha
- [ ] Editar usuários
- [ ] Editar clientes
- [ ] Busca/filtro
- [ ] Paginação
- [ ] Autenticação 2FA
- [ ] Auditoria de ações

---

## 🆘 Quando Tudo Falhar

1. **Parar tudo**
   ```bash
   Ctrl+C em todos terminais
   ```

2. **Limpar**
   ```bash
   taskkill /F /IM node.exe
   ```

3. **Recomeçar**
   ```bash
   firebase emulators:start
   npx ts-node setup-admin.ts
   cd hosting && npm run dev
   ```

4. **Se ainda não funcionar**
   - Verificar arquivo `account service key.json`
   - Verificar projeto Firebase
   - Verificar porta 4000/3000 livres
   - Verificar npm/node instalado

---

**Última atualização:** 01/02/2026  
**Versão:** 1.0.0  
**Status:** ✅ Pronto para QA
