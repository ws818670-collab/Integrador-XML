# 🔄 Scripts de Migração para Multi-Tenant

## 📊 Status Atual

✅ **Migração Concluída**
- 2 clientes migrados de `/clients` → `/tenants`
- Admin associado aos 2 tenants
- 70 logs migrados com sucesso
- 3 credenciais migradas com sucesso

---

## 🛠️ Scripts Disponíveis

### 1. **diagnose-migration.js** - 🔍 Diagnóstico
Mostra a estrutura atual de dados no Firestore.

```bash
node diagnose-migration.js
```

**Saída:**
- Usuários em `/users`
- Clientes em `/clients` (estrutura antiga)
- Tenants em `/tenants` (estrutura nova)
- Discrepâncias e validações

**Quando usar:** Sempre que quiser verificar estado atual dos dados.

---

### 2. **migrate-to-tenants.js** - 📦 Migração (JÁ EXECUTADO)
Migra clientes de `/clients` para `/tenants`.

```bash
node migrate-to-tenants.js
```

**O que faz:**
- ✅ Backup de `/clients`
- ✅ Copia clientes para `/tenants`
- ✅ Migra dados aninhados (credentials, logs)
- ✅ Corrige referências de usuários
- ✅ Cria backups em `./migration-backups/`

**Status:** ✅ Já foi executado com sucesso!

---

### 3. **auto-link-users-to-tenants.js** - 🔗 Auto-Associar (JÁ EXECUTADO)
Vincula admin a TODOS os tenants automaticamente.

```bash
node auto-link-users-to-tenants.js
```

**O que faz:**
- ✅ Admin → Acesso a TODOS os tenants
- ✅ Outros usuários → Sem mudanças

**Status:** ✅ Já foi executado com sucesso!

---

### 4. **link-users-to-tenants.js** - 🎯 Associação Manual (INTERATIVO)
Permite vincular usuários a tenants de forma granular.

```bash
node link-users-to-tenants.js
```

**O que faz:**
- 👥 Selecione um usuário
- 📋 Selecione quais tenants ele pode acessar
- ✅ Salva associações

**Quando usar:** Para dar acesso a usuários comuns em tenants específicos.

**Exemplo:**
```
📌 Selecione o usuário:
  1. suporten1@jdmsconsulting.com.br 👤 USER
  2. william.wfs.santos@hotmail.com 👨‍💼 ADMIN

Opção: 1

👤 Usuário: suporten1@jdmsconsulting.com.br
Tenants atuais: Nenhum

📌 Selecione os tenants:
  1. Cummins do Brasil (5Ex7TXLLhTlvcBHIZL8z)
  2. Elera (8hL1SuwXKH6c0a9KPEx7)

Opções: 1,2

✅ Vinculado a 2 tenants
```

---

### 5. **create-tenant-helper.js** - ➕ Criar Tenant
Cria um novo tenant com dados de exemplo.

```bash
node create-tenant-helper.js
```

**Edite os parâmetros no script antes de executar:**
```javascript
await createTenant({
  tenantId: 'seu_id_aqui',
  name: 'Sua Empresa',
  cnpj: '12.345.678/0001-90',
  description: 'Descrição opcional',
});
```

**Ou use via UI:** Acesse https://integrador-xml.web.app/admin → "+ Novo Tenant"

---

### 6. **validate-migration.js** - ✅ Validação
Verifica integridade da migração.

```bash
node validate-migration.js
```

**Verifica:**
- ✅ Tenants válidos e completos
- ✅ Dados aninhados migrados
- ✅ Referências de usuários
- ✅ Security rules
- ✅ Preparação para deploy

**Resultado esperado:**
```
🎉 MIGRAÇÃO VALIDADA COM SUCESSO!

✨ Próximas etapas:
   1. Fazer logout/login para limpar cache
   2. Selecionar um cliente no dropdown
   3. Verificar se logs carregam
   4. Testar processar um XML
```

---

## 🚀 Quick Start (Ordem Recomendada)

### Início
```bash
# 1. Verificar estado atual
node diagnose-migration.js

# 2. Validar que tudo foi migrado
node validate-migration.js
```

### Administração
```bash
# 3. Se precisar vincular usuários
node link-users-to-tenants.js

# 4. Se precisar criar novo tenant
node create-tenant-helper.js
```

### Deploy
```bash
# 5. Build
npm run build

# 6. Deploy (no Firebase)
firebase deploy --only hosting
firebase deploy --only functions
```

---

## 📁 Estrutura de Backups

Todos os scripts criam backups em `./migration-backups/`:

```
migration-backups/
├── clients-backup-2026-02-16T15-04-37-604Z.json
├── users-backup-2026-02-16T15-04-37-604Z.json
└── ...
```

**Para restaurar:**
1. Abra o arquivo JSON
2. Copie manualmente para Firestore via Console
3. OU use um script de restore (contate dev)

---

## ❓ Troubleshooting

| Problema | Solução |
|----------|---------|
| "Nenhum cliente disponível" | `node auto-link-users-to-tenants.js` |
| Logs não carregam | `node validate-migration.js` + F5 |
| Usuário sem acesso | `node link-users-to-tenants.js` |
| Dúvida na estrutura | `node diagnose-migration.js` |

---

## 📖 Documentação Relacionada

- **MIGRACAO-PARA-TENANTS.md** - Detalhes completos da migração
- **PLANO-DE-TESTES-MIGRACAO.md** - Checklist de validação
- **COMO-CRIAR-TENANTS.md** - Como criar novos tenants
- **firestore.rules** - Regras de segurança multi-tenant

---

## 📝 Notas

- ✅ Dados em `/clients` são mantidos para compatibilidade reversa
- ✅ Todos os scripts fazem backups antes de modificar dados
- ✅ Zero perda de dados (tudo foi copiado, não movido)
- ⚠️ Security rules devem estar configuradas para `/tenants` (verifique firestore.rules)

---

**Última atualização:** 2026-02-16
**Status:** ✅ Migração Completa

