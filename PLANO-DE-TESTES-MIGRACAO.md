# 🧪 Plano de Testes: Validação de Migração para Multi-Tenant

## ✅ Status: Pronto para Testes

A migração foi concluída com sucesso! Todos os dados estão em `/tenants`. Agora é hora de validar que tudo funciona no navegador.

---

## 📋 Checklist de Testes

### Fase 1: Autenticação (5 min)

- [ ] **Teste 1.1:** Logout completo
  ```
  1. Acesse: https://integrador-xml.web.app
  2. Se já está logado, clique no menu → "🚪 Sair"
  3. Confirme logout (página deve redirecionar para /login)
  ```
  ✅ Esperado: Página de login aparece

- [ ] **Teste 1.2:** Login com Admin
  ```
  1. Email: william.wfs.santos@hotmail.com
  2. Senha: (sua senha)
  3. Clique "Entrar"
  ```
  ✅ Esperado: Redirecionado para / (Dashboard)

- [ ] **Teste 1.3:** Verificar perfil
  ```
  1. No navbar (top), você deve ver seu nome/email
  2. Role deve ser ADMIN (mostrado em algum lugar)
  ```
  ✅ Esperado: Perfil carregado com nome correto

---

### Fase 2: Seletor de Clientes (5 min)

- [ ] **Teste 2.1:** Dropdown de clientes
  ```
  1. No navbar, clique em "📋 Selecione um Cliente"
  2. Um dropdown deve aparecer com opções
  ```
  ✅ Esperado: Dropdown mostra 2 clientes:
  - "Cummins do Brasil"
  - "Elera"

- [ ] **Teste 2.2:** Selecionar cliente
  ```
  1. Clique em "Cummins do Brasil"
  2. Página deve se atualizar
  ```
  ✅ Esperado: Cliente selecionado, navbar reflete seleção

- [ ] **Teste 2.3:** Trocar de cliente
  ```
  1. Clique novamente na dropdown
  2. Selecione "Elera"
  ```
  ✅ Esperado: Cliente muda sem reload

---

### Fase 3: Carregamento de Logs (10 min)

- [ ] **Teste 3.1:** Verificar logs do cliente
  ```
  1. Com "Cummins do Brasil" selecionado, vá para /logs
  2. A página deve carregar logs
  ```
  ✅ Esperado: Lista de logs mostra processos anteriores

- [ ] **Teste 3.2:** Trocar cliente e ver logs diferentes
  ```
  1. Selecione "Elera" na dropdown
  2. Verifique se os logs mudaram
  ```
  ✅ Esperado: Logs são filtrados por cliente

- [ ] **Teste 3.3:** Visualizar detalhes de um log
  ```
  1. Clique em um log na lista (lado esquerdo)
  2. Detalhes devem aparecer no lado direito
  ```
  ✅ Esperado: Mostra status, XML enviado, resposta Avalara

---

### Fase 4: Painel Administrativo (5 min)

- [ ] **Teste 4.1:** Acessar admin
  ```
  1. Clique em "⚙️ Admin" no navbar
  ```
  ✅ Esperado: Redireciona para /admin (só admins podem ver)

- [ ] **Teste 4.2:** Criar novo tenant
  ```
  1. Clique em "+ Novo Tenant"
  2. Preencha:
     - ID: test_tenant_001
     - Nome: Test Tenant
  3. Clique "✅ Criar Tenant"
  ```
  ✅ Esperado: Mensagem "✅ Tenant 'Test Tenant' criado com sucesso"

- [ ] **Teste 4.3:** Verificar novo tenant no dropdown
  ```
  1. Volte para a homepage
  2. Abra o dropdown de clientes
  ```
  ✅ Esperado: "Test Tenant" aparece na lista

---

### Fase 5: Funcionalidade de Processamento (10 min)

- [ ] **Teste 5.1:** Acessar credenciais
  ```
  1. Selecione "Cummins do Brasil"
  2. Na homepage, clique em "⚙️ Configurar Credenciais"
  ```
  ✅ Esperado: Modal/painel de credenciais aparece

- [ ] **Teste 5.2:** Verificar credenciais existentes
  ```
  1. Verifique se Client ID está preenchido (de migrações anteriores)
  2. Se houver, significa que dados foram migrados ✅
  ```
  ✅ Esperado: Credenciais mostram investimentos anteriores

- [ ] **Teste 5.3:** Processar um XML (opcional)
  ```
  1. Clique em "📤 Selecione um arquivo XML"
  2. Escolha um XML NFe válido
  3. Clique "🔄 Enviar para Avalara"
  4. Aguarde processamento
  ```
  ✅ Esperado: Log novo aparece em /logs com status "processando" → "sucesso"

---

## 🧪 Testes de Regressão (Extra)

- [ ] **Teste 6.1:** Logout e login novamente
  ```
  1. Clique "🚪 Sair"
  2. Faça login novamente
  3. Verifique se cliente selecionado é lembrado
  ```
  ✅ Esperado: Cliente persiste após logout/login (se implementado) OU volta ao padrão

- [ ] **Teste 6.2:** Usuário comum (sem acesso)
  ```
  1. Logout
  2. Tente login com outro usuário (ex: suporten1@jdmsconsulting.com.br)
  3. Veja se ele tem acesso a clientes
  ```
  ✅ Esperado: "Nenhum cliente disponível" (pois não foi associado a nenhum tenant)

- [ ] **Teste 6.3:** Verificar se função createTenant funciona
  ```
  1. Em /admin, crie outro tenant via UI
  2. Verifique no Firestore em /tenants/{newId}
  ```
  ✅ Esperado: Novo documento criado em /tenants

---

## 🎯 Validação Final

Preencha abaixo se todos os testes passaram:

| Fase | Testes | Status |
|------|--------|--------|
| 1. Autenticação | 3/3 | [ ] ✅ / [ ] ❌ |
| 2. Seletor de Clientes | 3/3 | [ ] ✅ / [ ] ❌ |
| 3. Carregamento de Logs | 3/3 | [ ] ✅ / [ ] ❌ |
| 4. Admin | 3/3 | [ ] ✅ / [ ] ❌ |
| 5. Processamento | 3/3 | [ ] ✅ / [ ] ❌ |
| **Total** | **15/15** | **[ ] ✅ / [ ] ❌** |

---

## 🐛 Se Encontrar Problemas

### Problema: "Nenhum cliente disponível"
**Solução:**
1. Execute: `node auto-link-users-to-tenants.js`
2. Faça logout/login
3. Recarregue com F5

### Problema: Logs não carregam
**Solução:**
1. Execute: `node diagnose-migration.js`
2. Verifique se logs estão em `/tenants/{clientId}/integration_logs`
3. Confira Firestore security rules

### Problema: Não consegue criar tenant via UI
**Solução:**
1. Verifique se é admin (role === 'admin')
2. Abra console (F12) e procure por erros
3. Execute em alternativa: `node create-tenant-helper.js`

### Problema: Cache não foi limpo
**Solução:**
1. Abra DevTools (F12)
2. Vá para Application → Storage
3. Clique "Clear site data"
4. Recarregue com Ctrl+Shift+R

---

## 📊 Resultado Esperado Após Testes

Após completar todos os testes com ✅, você terá confirmado:

✅ Autenticação funciona corretamente
✅ Sistema multi-tenant está operacional
✅ Dados foram migrados completamente
✅ Usuários conseguem acessar clientes
✅ Logs carregam por tenant
✅ Admin consegue criar novos tenants
✅ Processamento de XMLs continua funcionando

**Neste ponto, você pode confiar que a migração foi bem-sucedida! 🎉**

---

## 📞 Próximas Etapas (Após Validação)

1. **Documentar Procedimentos:**
   - Como criar novo tenant
   - Como adicionar usuários
   - Como processar XMLs

2. **Treinar Usuários:**
   - Sentar com adm e usuários chave
   - Explicar novo fluxo de seleção de clientes
   - Responder perguntas

3. **Deploy em Produção (se ainda não feito):**
   ```bash
   npm run build
   firebase deploy
   ```

4. **Monitorar Primeiros Dias:**
   - Ver logs em https://console.firebase.google.com/project/integrador-xml/functions
   - Alertar para problemas de acesso
   - Coletar feedback

5. **Limpeza (Após 1-2 Semanas):**
   - Considerar deletar `/clients` (após confirmar tudo funciona)
   - Documentar no README

---

**Boa sorte com os testes! 🚀**

Se precisar de ajuda, execute:
```bash
node diagnose-migration.js      # Ver estrutura
node validate-migration.js      # Validar integridade
```

---

**Data:** 2026-02-16
**Versão:** Migration v1.0
