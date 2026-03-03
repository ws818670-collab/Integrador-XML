<!-- Guia Rápido de Inicialização do Sistema -->

# ⚡ Quick Start - Sistema de Login

## 🚀 Execute em 5 Minutos

### Terminal 1: Iniciar Emuladores Firebase

```bash
cd c:\Meus-Projetos\Integrador\ XML\ NFE
firebase emulators:start
```

**Esperado:**
```
✔ All emulators ready! It is now safe to connect to the emulator suite UI.
Emulator Suite: http://localhost:4000
```

### Terminal 2: Criar Usuário Admin

```bash
cd c:\Meus-Projetos\Integrador\ XML\ NFE
npx ts-node setup-admin.ts
```

**Esperado:**
```
✅ ADMIN CRIADO COM SUCESSO
║ Nome:     William                                      
║ Email:    william.wfs.santos@hotmail.com              
║ Senha:    Will@1710                                   
║ Role:     admin                                       
```

### Terminal 3: Iniciar Aplicação

```bash
cd c:\Meus-Projetos\Integrador\ XML\ NFE\hosting
npm run dev
```

**Esperado:**
```
  VITE v7.2.4  ready in 123 ms

  ➜  Local:   http://localhost:3000/
  ➜  press h + enter to show help
```

### Abra no Navegador

```
http://localhost:3000
```

---

## 🔐 Fazer Login

**Página de Login → Preencher:**
- Email: `william.wfs.santos@hotmail.com`
- Senha: `Will@1710`
- Clique: "Entrar"

**Esperado:** 🟡 Ir para painel de admin "Gestão de Usuários e Clientes"

---

## 🧪 Testes Rápidos (2 min)

### Teste 1: Criar Usuário

1. Aba "👥 Usuários"
2. Nome: `Teste User`
3. Email: `teste@qa.com`
4. Senha: `Teste123`
5. Clique: "Criar Usuário"
6. ✅ Deve aparecer na tabela

### Teste 2: Criar Cliente

1. Aba "🏢 Clientes"
2. Nome: `Empresa Teste`
3. CNPJ: `11.222.333/0001-44`
4. Clique: "Criar Cliente"
5. ✅ Deve aparecer em card

### Teste 3: Vincular Cliente

1. Volte à aba "👥 Usuários"
2. Clique "+ Cliente" no usuário criado
3. Selecione "Empresa Teste"
4. ✅ Deve aparecer na coluna "Clientes"

### Teste 4: Login com User Normal

1. Clique "Sair"
2. Email: `teste@qa.com`
3. Senha: `Teste123`
4. ✅ Deve ir para app principal (não admin panel)

---

## ✅ Validação Rápida

| Passo | Status | Ação |
|-------|--------|------|
| 1. Admin logado | ✅ | Ir para painel |
| 2. Criar usuário | ✅ | Deve aparecer em tabela |
| 3. Criar cliente | ✅ | Deve aparecer em card |
| 4. Vincular | ✅ | Deve aparecer em coluna |
| 5. User login | ✅ | Deve ir para app principal |

**Se todos ✅:** Sistema funcionando! 🎉

---

## 🛑 Troubleshooting Rápido

### Erro: "Emulator não conecta"

```bash
# Matando porta 4000 (Windows)
netstat -ano | findstr :4000
taskkill /PID <PID> /F

# Reiniciar
firebase emulators:start
```

### Erro: "Admin não criado"

```bash
# Verificar se emulator está rodando
# Reexecutar setup
npx ts-node setup-admin.ts
```

### Erro: "Página não carrega"

```bash
# Limpar cache
Ctrl+Shift+Delete

# Recarregar
F5 ou Ctrl+R
```

---

## 🎯 Próximos Passos

Após validação rápida acima:

1. **Executar QA-TEST-CHECKLIST.md completo**
2. **Documentar qualquer problema encontrado**
3. **Informar se pronto para teste em QA**

---

**⏱️ Tempo Total:** ~5 minutos  
**📌 Status:** Pronto para QA  
**🚫 Não fazer deploy:** Apenas teste em ambiente local
