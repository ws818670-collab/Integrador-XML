# 🔄 Documentação: Migração para Arquitetura Multi-Tenant

## Resumo Executivo

O sistema foi migrado com sucesso de uma arquitetura centralizada para **multi-tenant**:

### O que mudou:

| Aspecto | Antes | Depois |
|---------|-------|--------|
| **Armazenamento de Clientes** | `/clients/{id}` | `/tenants/{id}` |
| **Acesso a dados** | Compartilhado (problemas de isolamento) | Isolado por tenant |
| **Logs** | `/clientes/{id}/integration_logs` | `/tenants/{id}/integration_logs` |
| **Credenciais** | `/clients/{id}/credentials` | `/tenants/{id}/credentials` |
| **Escala** | Até 1 cliente | Múltiplos tenants simultâneos |

---

## ✅ Etapas de Migração Realizadas

### 1. **Backup de Dados** 📦
- ✅ Todos os dados de `/clients` foram copiados para segurança
- ✅ Backups salvos em `./migration-backups/`
- ✅ Arquivos de backup: `clients-backup-*.json` e `users-backup-*.json`

### 2. **Cópia de Clientes para Tenants** 📋
- ✅ 2 clientes migrados:
  - `5Ex7TXLLhTlvcBHIZL8z` → Cummins do Brasil
  - `8hL1SuwXKH6c0a9KPEx7` → Elera

### 3. **Migração de Dados Aninhados** 🔀
- ✅ Credenciais: Movidas de `/clients/{id}/credentials` → `/tenants/{id}/credentials`
- ✅ Logs: Movidos de `/clients/{id}/integration_logs` → `/tenants/{id}/integration_logs`

### 4. **Validação e Correção de Referências** ✅
- ✅ 1 usuário corrigido (admin com referência inválida)
- ✅ Todas as referências agora apontam para tenants válidos

### 5. **Associação de Usuários a Tenants** 🔗
- ✅ Admin (`william.wfs.santos@hotmail.com`): Acesso a 2 tenants
- ✅ Outros usuários: Aguardando atribuição manual (nenhum acesso por enquanto)

---

## 📊 Resultado Final

```
ANTES DA MIGRAÇÃO:
─────────────────────
Usuários: 5
Clientes (/clients): 2
Tenants (/tenants): 0
Problemas: ⚠️  Admin com referência a cliente inexistente

DEPOIS DA MIGRAÇÃO:
─────────────────────
Usuários: 5
Clientes (/clients): 2 (ainda existem para compatibilidade reversa)
Tenants (/tenants): 2 ✅ NOVOS
Admin vinculado a: 2 tenants ✅
Status: ✅ MIGRAÇÃO BEM-SUCEDIDA
```

---

## 🚀 Como Usar Agora

### Para o Admin

1. **Acessar a interface:**
   ```
   https://integrador-xml.web.app
   ```

2. **Fazer login:**
   - Email: `william.wfs.santos@hotmail.com`
   - Senha: (sua senha)

3. **Selecionar um tenant:**
   - Clique em "📋 Selecione um Cliente"
   - Você verá: "Cummins do Brasil" e "Elera"
   - Selecione um para visualizar logs e processar XMLs

4. **Acessar painel administrativo:**
   - Clique em "⚙️ Admin" (no navbar)
   - Aqui você pode criar novos tenants

### Para Outros Usuários

Os usuários comuns não têm nenhum tenant associado ainda. Para vinculá-los:

**Opção 1: Via script interativo**
```bash
node link-users-to-tenants.js
```
Permite seleção manual de quais tenants cada usuário pode acessar.

**Opção 2: Editar manualmente no Firestore**
1. Acesse: https://console.firebase.google.com/project/integrador-xml/firestore
2. Navegue até: `/users/{uid}`
3. Edite o campo `clientIds` adicionando o ID do tenant

---

## 🔧 Scripts Disponíveis

### 1. **diagnose-migration.js** - Diagnóstico
```bash
node diagnose-migration.js
```
Mostra:
- Usuários em `/users`
- Clientes em `/clients`
- Tenants em `/tenants`
- Discrepâncias e validações

### 2. **migrate-to-tenants.js** - Migração (JÁ EXECUTADO)
```bash
node migrate-to-tenants.js
```
Realiza a migração completa (com confirmação interativa).

### 3. **auto-link-users-to-tenants.js** - Auto-associação de Admin
```bash
node auto-link-users-to-tenants.js
```
Vincula admins a TODOS os tenants automaticamente.

### 4. **link-users-to-tenants.js** - Associação Manual
```bash
node link-users-to-tenants.js
```
Interface interativa para vincular usuários a tenants de forma granular.

---

## 💾 Backups e Reversão

### Localização dos Backups
```
c:\Meus-Projetos\Integrador XML NFE\migration-backups\
├── clients-backup-2026-02-16T15-04-37-604Z.json
└── users-backup-2026-02-16T15-04-37-604Z.json
```

### Como Reverter (se necessário)

Se algo der errado, você pode restaurar a partir dos backups:

1. **Backup dos dados atuais:**
   ```bash
   node diagnose-migration.js > current-state.txt
   ```

2. **Restaurar de `/clients`:**
   - Como a migração NÃO deletou `/clients`, os dados antigos ainda existem
   - Se precisar reverter completamente, use os backups JSON

3. **Deletar `/tenants` (se necessário):**
   ```bash
   # 1. Faça backup de /tenants
   # 2. No Firebase Console, delete os documentos em /tenants
   # 3. Restaure os dados de /clients se precisar
   ```

---

## 🔐 Segurança

### O que foi preservado:
- ✅ Autenticação Firebase Auth intacta
- ✅ Firestore Security Rules ainda aplicadas
- ✅ Isolation por tenant (cada tenant seus próprios dados)
- ✅ Controle de acesso: Admin → todos tenants, Users → tenants específicos

### O que mudou:
- ⚠️ Estrutura de armazenamento: `/clients` → `/tenants`
- ⚠️ Paths de dados aninhados: `/{type}/credentials` agora tem mesmo isolamento que logs

---

## ✨ Próximas Etapas Recomendadas

### Curto Prazo (Imediato)
1. ✅ Testar login e seletor de clientes com o admin
2. ✅ Verificar se os 2 tenants aparecem no dropdown
3. ✅ Validar que logs/credenciais foram migrados

### Médio Prazo (Esta semana)
1. 📝 Documentar política de acesso para cada usuário
2. 🔗 Executar `link-users-to-tenants.js` para vincular usuários comuns
3. 🧪 Testar processamento de XMLs com um tenant

### Longo Prazo (Próximas semanas)
1. 🔄 Considerar deletar `/clients` após confirmar que tudo funciona
2. 📊 Monitorar performance e acessos
3. 🚀 Planejar Phase 3 (automação de agendamentos)

---

## ❓ Perguntas Frequentes

### P: Os dados antigos em `/clients` serão deletados?
**R:** Não. A migração foi conservadora e mantém `/clients` para compatibilidade reversa. Você pode deletar manualmente quando estiver confiante de que tudo funciona em `/tenants`.

### P: Um usuário pode acessar múltiplos tenants?
**R:** Sim! Cada usuário tem um array `clientIds` que pode conter vários tenant IDs. A interface permite selecionar qual tenant usar.

### P: Como adicionar um novo tenant?
**R:** Via `/admin` → "+ Novo Tenant" ou via script:
```bash
node create-tenant-helper.js
```

### P: Posso reverter para `/clients`?
**R:** Sim, os dados originais ainda existem. Se precisar, os backups estão em `./migration-backups/`.

### P: O sistema funcionará dois arquivos ao mesmo tempo?
**R:** Sim, enquanto houver código que leia `/clients`, ambas funcionam. A recomendação é migrar completamente para `/tenants` após validação.

---

## 📞 Troubleshooting

### Problema: "Nenhum cliente disponível" após login
**Solução:**
1. Verifique se o usuário tem `clientIds` populado: `/users/{uid}/clientIds`
2. Verifique se os tenant IDs em `clientIds` realmente existem em `/tenants`
3. Execute: `node diagnose-migration.js`

### Problema: Admin não vê tenants
**Solução:**
1. Confirme que o admin tem role `"admin"` em `/users/{uid}/role`
2. Execute: `node auto-link-users-to-tenants.js`

### Problema: Dados de logs/credenciais faltando
**Solução:**
1. Verifique em `/tenants/{id}/integration_logs` se existem documentos
2. Se não encontrar, os dados podem estar ainda em `/clients/{id}/integration_logs`
3. Copie manualmente ou execute o script de migração novamente

---

## 📈 Métricas de Sucesso

✅ **Todos os OK:**
- [x] 2 tenants criados em `/tenants`
- [x] Dados de `/clients` copiados
- [x] Admin associado a tenants
- [x] 0 referências inválidas
- [x] Backups salvos

---

**Status:** ✅ **MIGRAÇÃO CONCLUÍDA COM SUCESSO**

**Data:** 2026-02-16
**Executado por:** Sistema de Migração Automática

---

## 📚 Referências

- `diagnose-migration.js` - Análise de estrutura
- `migrate-to-tenants.js` - Cópia de dados
- `auto-link-users-to-tenants.js` - Associação de admin
- `link-users-to-tenants.js` - Associação manual
- `create-tenant-helper.js` - Criar novos tenants
- `COMO-CRIAR-TENANTS.md` - Guia de criação de tenants
- `firestore.rules` - Regras de segurança
