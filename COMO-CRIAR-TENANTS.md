# 🏢 Como Criar Tenants no Sistema

Você tem **3 opções** para criar tenants:

## Opção 1️⃣: Via Interface Administrativa (Mais Fácil) ✨

1. **Acesse a URL:** https://integrador-xml.web.app/admin
   - Você será redirecionado automaticamente se for admin
   
2. **Clique em "+ Novo Tenant"**
   
3. **Preencha o formulário:**
   - **ID do Tenant** (obrigatório): Ex: `jcVd1ZDaYY8d2Y9blum`
   - **Nome da Empresa** (obrigatório): Ex: `Minha Empresa LTDA`
   - **CNPJ** (opcional): Ex: `12.345.678/0001-90`
   - **Descrição** (opcional): Informações adicionais
   
4. **Clique em "✅ Criar Tenant"**
   
5. **Pronto!** ✅ O tenant foi criado e já aparece no seletor de clientes

---

## Opção 2️⃣: Via Script Node.js (Para Automação)

Se preferir criar tenants via script:

```bash
# 1. Certifique-se de que tem o arquivo de credenciais Firebase
#    (Deve estar em: c:\Meus-Projetos\Integrador XML NFE\account service key.json)

# 2. Execute o script
node create-tenant-helper.js
```

O script criará um tenant de exemplo com ID `jcVd1ZDaYY8d2Y9blum`.

---

## Opção 3️⃣: Via Firebase CLI Shell (Para Desenvolvimento)

```bash
# 1. Inicie o shell das Cloud Functions
npm run build
firebase functions:shell

# 2. Na shell interativa, execute:
createTenant({
  tenantId: 'jcVd1ZDaYY8d2Y9blum',
  name: 'Minha Empresa',
  cnpj: '12.345.678/0001-90',
  description: 'Tenant de teste'
})

# 3. Você verá:
# ✅ Tenant criado com sucesso!
#    ID: jcVd1ZDaYY8d2Y9blum
#    Nome: Minha Empresa
#    Modelos Habilitados: 55, 57
```

---

## 🔍 Verificração

Após criar o tenant, você pode:

1. **Na interface web:**
   - Faça logout e login novamente
   - O tenant deve aparecer no seletor "📋 Selecione um Cliente"
   - Os logs começarão a carregar

2. **No Firebase Console:**
   - Acesse: https://console.firebase.google.com/project/integrador-xml/firestore
   - Navegue até: `tenants/{tenantId}`
   - Deve existir um documento com os dados criados

3. **Nos Logs do Sistema:**
   - Acesse: https://integrador-xml.web.app/logs
   - O tenant selecionado exibirá seus logs

---

## ⚠️ Campos Obrigatórios

| Campo | Descrição | Exemplo |
|-------|-----------|---------|
| **tenantId** | ID único do tenant (sem espaços ou caracteres especiais) | `jcVd1ZDaYY8d2Y9blum` |
| **name** | Nome da empresa | `Acme Inc.` |
| **enabledModels** | Modelos habilitados (padrão: 55, 57) | `['55', '57']` |

---

## 🚀 Próximas Etapas

Após criar um tenant:

1. **Adicionar credenciais Avalara:**
   - Na página principal, clique em "⚙️ Configurar Credenciais"
   - Insira seu Client ID e Client Secret

2. **Processar XMLs:**
   - Clique em "📤 Selecione um arquivo XML"
   - Escolha um arquivo NF-e ou CT-e
   - Clique em "🔄 Enviar para Avalara"

3. **Consultar Logs:**
   - Em "/logs", você verá o histórico de integrações
   - Status, erros e respostas Avalara

---

## ❓ Troubleshooting

### "❌ Apenas administradores podem criar tenants"
- Verifique se você está logado como admin
- Seu usuário deve ter `role: 'admin'` no Firestore

### "❌ Tenant {tenantId} já existe"
- O tenant com esse ID já foi criado
- Use um ID diferente ou delete o tenant existente

### "⚠️ Nenhum cliente disponível"
- Após criar um tenant, faça logout e login novamente
- Ou recarregue a página com F5

---

## 📊 Estrutura Criada no Firestore

```
/tenants/{tenantId}
├── name: string
├── cnpj: string | null
├── description: string
├── enabledModels: string[]  // ['55', '57']
├── createdBy: string
├── createdAt: Timestamp
└── updatedAt: Timestamp
```

---

**Criado em:** 2026-02-16
**Última atualização:** 2026-02-16
