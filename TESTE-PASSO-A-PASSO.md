# 🎯 GUIA PASSO-A-PASSO: TESTE COMPLETO DO SISTEMA

## 📋 O Que Vai Acontecer?

```
Você insere credenciais
         ↓
    [Validar]
         ↓
Firebase salva as credenciais
         ↓
Você faz upload de um XML
         ↓
[AUTOMÁTICO] Processa o XML
         ↓
Converte para JSON (estrutura flat)
         ↓
Envia para Avalara Tax Compliance
         ↓
Mostra resposta em tempo real
         ↓
✅ Sucesso!
```

---

## 🚀 INICIANDO O TESTE

### **Passo 1: Certifique-se de que tudo está compilado**

```bash
# Em c:\Meus-Projetos\Integrador XML NFE\functions
npm run build

# Verificar se não há erros (deve acabar aqui)
```

**Resultado esperado:**
```
> functions@1.0.0 build
> tsc
```

### **Passo 2: Inicie o Frontend**

```bash
cd c:\Meus-Projetos\Integrador XML NFE\hosting
npm run dev
```

**Resultado esperado:**
```
  VITE v7.3.1  ready in 234 ms

  ➜  Local:   http://localhost:5173/
  ➜  press h to show help
```

### **Passo 3: Abra no navegador**

Clique em **http://localhost:5173/** ou digite na barra de endereço.

**Você vai ver:**

```
┌──────────────────────────────────────────────────────┐
│  🔌 Integrador Fiscal                         📋 Logs│
│                                                       │
│  Integração de Documentos Fiscais                   │
│  Processe suas notas fiscais (NF-e modelo 55) ...   │
│                                                       │
├──────────────────────────────────────────────────────┤
│                                                       │
│  Credenciais Avalara          Executar Integração   │
│  ┌────────────────────┐      ┌──────────────────┐  │
│  │ Client ID: [_____] │      │ Modelo de Doc:  │  │
│  │ Secret:    [_____] │      │ [▼ NFe Modelo 55]│  │
│  │ Ambiente:  [▼ Sand]│      │                  │  │
│  │ [✅ Validar]       │      │ [▶️ Iniciar...]  │  │
│  └────────────────────┘      └──────────────────┘  │
│                                                       │
│  Upload de Arquivos XML                             │
│  ┌──────────────────────────────────────────────┐  │
│  │  📤                                           │  │
│  │  Arraste arquivos XML aqui ou clique         │  │
│  │  para selecionar                             │  │
│  │                                               │  │
│  │  [🔍 Selecionar Arquivos]                   │  │
│  └──────────────────────────────────────────────┘  │
│                                                       │
└──────────────────────────────────────────────────────┘
```

---

## 📝 PASSO 1: INSERIR CREDENCIAIS

### **Ação:**
No card "Credenciais Avalara", preencha:

| Campo | Valor |
|-------|-------|
| **Client ID** | `<seu_client_id_avalara>` |
| **Client Secret** | `<seu_client_secret_avalara>` |
| **Ambiente** | Selecione `🧪 Sandbox` |

**Dica**: Se não tiver credenciais reais, use:
- Client ID: `test-client-id`
- Secret: `test-secret`

### **Depois:**
Clique em **"✅ Validar Credenciais"**

### **Resultado esperado:**
```
✅ Credenciais validadas e salvas no Firebase!
```

**Na tela:**
```
✅ Credenciais Avalara configuradas e validadas com sucesso
```

**O que aconteceu nos bastidores:**
- ✅ Firebase autenticou anonymously
- ✅ Cloud Function validou as credenciais
- ✅ Firestore salvou em `credentials/avalara`
- ✅ UI habilitou upload

---

## 📁 PASSO 2: FAZER UPLOAD DO XML

### **Opção A: Arrastar Arquivo**

1. Abra o gerenciador de arquivos
2. Navegue até: `c:\Meus-Projetos\Integrador XML NFE\Mapping\`
3. Procure por: **`35250961838884000142550040000090011005490610-procNFe (2).xml`**
4. **Arraste o arquivo** para a caixa "Arraste arquivos XML aqui"

### **Opção B: Clique Para Selecionar**

1. Clique em **"🔍 Selecionar Arquivos"**
2. Navegue e selecione o XML
3. Clique em **"Abrir"**

### **Resultado esperado - Validação:**

```
📋 Arquivo selecionado
✅ XML válido
✅ Modelo detectado: 55 (NFe)
📤 Upload do XML para Firebase Storage...
✅ XML enviado para: nfe-55/file-timestamp.xml

🔄 Iniciando processamento...
```

---

## ⚡ PASSO 3: PROCESSAMENTO AUTOMÁTICO

Após fazer upload, o sistema **automaticamente**:

1. **Lê credenciais do Firestore**
   ```
   ✅ Credenciais carregadas do Firestore
   Client ID: seu-id-aqui
   Ambiente: 🧪 SANDBOX
   ```

2. **Processa o XML**
   ```
   📥 XML RECEBIDO - filePath: nfe-55/file-1234567.xml
   ✅ XML lido do Storage (7514 caracteres)
   📋 XML (primeiros 300 chars):
   <?xml version="1.0" encoding="UTF-8"?><nfeProc...
   ✅ Validação OK
   ```

3. **Converte para JSON (estrutura flat)**
   ```
   🔄 CONVERTENDO XML → JSON (Modelo 55)...
   ✅ JSON CONVERTIDO
   📊 TAMANHO DO JSON: 2847 caracteres
   ```

4. **Envia para Avalara**
   ```
   🚀 CHAMA A API AVALARA...
   🔗 ENDPOINT DA API: https://api-gateway.sandbox.avalarabrasil.com.br/...
   🌍 AMBIENTE: SANDBOX
   📄 MÉTODO HTTP: POST
   📨 HEADERS: Content-Type: application/json, Authorization: Bearer ***
   ```

5. **Recebe resposta**
   ```
   Status HTTP: 200
   ✅ RESPONSE RECEBIDO
   📊 HTTP STATUS: 200 OK
   📊 RESPONSE BODY COMPLETO:
   "08562286-e7c9-44de-ade8-cce67b47e6a6"
   🆔 ID de Integração: 08562286-e7c9-44de-ade8-cce67b47e6a6
   ```

---

## ✅ PASSO 4: VERIFICAR RESULTADO

### **Na Tela (Seção "Log de Processamento")**

```
📄 Iniciando processamento: 35250961838884000142550040000090011005490610-procNFe (2).xml (Modelo 55)...

📥 XML RECEBIDO - filePath: nfe-55/file-1234567.xml
✅ XML lido do Storage (7514 caracteres)
✅ Validação OK

🔄 CONVERTENDO XML → JSON (Modelo 55)...
✅ JSON CONVERTIDO

🚀 CHAMA A API AVALARA...
🌍 AMBIENTE: SANDBOX

Status HTTP: 200

✅ SUCESSO! Documento enviado para Avalara

📊 Resposta da API:
"08562286-e7c9-44de-ade8-cce67b47e6a6"

✅ arquivo.xml processado com sucesso!
```

### **No Firestore**

#### **Collection: `credentials/avalara`**
```json
{
  "clientId": "seu-client-id",
  "clientSecret": "seu-client-secret",
  "environment": "sandbox",
  "savedAt": "2026-01-28T...",
  "validated": true
}
```

#### **Collection: `integration_responses` → novo documento**
```json
{
  "timestamp": "2026-01-28T15:45:00Z",
  "modelo": "55",
  "statusCode": 200,
  "success": true,
  "response": "08562286-e7c9-44de-ade8-cce67b47e6a6",
  "documentId": "08562286-e7c9-44de-ade8-cce67b47e6a6"
}
```

---

## 🎉 SUCESSO!

Se você viu:
- ✅ Credenciais validadas
- ✅ XML processado
- ✅ HTTP 200 da Avalara
- ✅ Document ID retornado

## 🎊 **PARABÉNS! TUDO FUNCIONANDO!**

---

## 🔄 PRÓXIMAS AÇÕES

### **Testar Novamente**

1. Selecione **outro XML** (ou o mesmo)
2. Ele **reutiliza automaticamente** as credenciais salvas
3. Processa novamente

### **Testar com Múltiplos XMLs**

1. Selecione **2 ou 3 XMLs** de uma vez
2. Sistema processa **sequencialmente**
3. Mostra logs para cada um

### **Visualizar Histórico**

Clique em **"📋 Logs"** no topo direito para ver todo o histórico de integrações.

---

## ❌ TROUBLESHOOTING

### **Problema: "Credenciais não encontradas no Firestore"**

**Causa**: Você não validou as credenciais

**Solução**:
1. Volte para a tela principal
2. Preencha o formulário de credenciais
3. Clique em "✅ Validar Credenciais"
4. Espere a mensagem de sucesso

---

### **Problema: "XML inválido"**

**Causa**: O arquivo não é um XML válido

**Solução**:
1. Verifique se é realmente um arquivo `.xml`
2. Tente usar o arquivo de teste fornecido:
   ```
   c:\Meus-Projetos\Integrador XML NFE\Mapping\35250961838884000142550040000090011005490610-procNFe (2).xml
   ```

---

### **Problema: "401 Unauthorized" do Avalara**

**Causa**: Credenciais Avalara incorretas

**Solução**:
1. Verifique Client ID e Secret no console Avalara
2. Verifique se está no ambiente correto (Sandbox)
3. Tente novamente

---

### **Problema: "Network Error" ou timeout**

**Causa**: Problema de conexão

**Solução**:
1. Verifique sua conexão com internet
2. Verifique se Firestore está acessível
3. Tente recarregar a página (F5)
4. Reinicie o frontend:
   ```bash
   # Pressione Ctrl+C no terminal
   npm run dev
   ```

---

### **Problema: Processamento não inicia após upload**

**Causa**: Cloud Functions não estão ativas

**Solução**:
1. Certifique-se que as Cloud Functions estão **DEPLOYADAS**:
   ```bash
   firebase deploy --only functions
   ```
2. Ou use Cloud Run em vez de Functions se necessário

---

## 📊 ESTRUTURA DE DADOS

### **JSON Gerado (Estructura FLAT)**

```json
{
  "codigoEmpresa": "61838884000142",
  "modelo": "55",
  "parceiro": {
    "codigo": "61838884000304",
    "endereco": "AV GURY MARQUES",
    "numero": "5185",
    "complemento": "APT 101"
  },
  "dataEmissao": "2025-09-15T12:33:00-03:00",
  "dataEntradaSaida": "2025-09-15T12:33:00-03:00",
  "periodoEscrituracao": "2025-09",
  "cfop": "5409",
  "itens": [
    {
      "item": {
        "codigo": "001",
        "descricao": "PRODUTO TESTE",
        "unidadeMedida": "UN",
        "classificacaoFiscal": "12345678"
      },
      "cest": "",
      "quantidade": 10,
      "precoUnitario": 100.00
    }
  ]
}
```

**Características:**
- ✅ `parceiro.endereco` = string (não objeto)
- ✅ `dataEmissao` em root level (não em `datas` aninhado)
- ✅ `cfop` = string (não objeto)
- ✅ `cest` = string vazia "" (compatível com Avalara)
- ✅ Sem nenhum objeto aninhado indevido

---

## 🎓 CONCEITOS

### **O que é Firestore?**
Banco de dados NoSQL em nuvem (real-time) do Firebase.

**Onde suas credenciais são guardadas:**
- Collection: `credentials`
- Document: `avalara`
- Fields: clientId, clientSecret, environment, etc.

**Vantagem:** Reutilização automática em próximos uploads.

---

### **O que é Cloud Function?**
Função serverless (sem servidor) executada na nuvem.

**Função: `processXMLManual`**
- Input: XML filePath + modelo + credenciais
- Output: Resposta da Avalara + logs
- Tempo: ~30 segundos (inclui polling)

---

### **O que é Avalara Tax Compliance?**
Plataforma para integração de documentos fiscais.

**Endpoint:** `POST /taxcompliance/v2/fiscal/dfe`
**Autenticação:** OAuth 2.0 Client Credentials
**Resposta:** Document ID (UUID) se sucesso

---

## 🔐 SEGURANÇA

✅ **Credenciais Avalara**
- Salvos no Firestore (criptografado em repouso)
- Nunca expostos no frontend
- Token OAuth gerado no backend (seguro)

✅ **XML**
- Armazenado em Cloud Storage
- Acesso controla via Firestore Rules
- Associado a usuário anônimo

✅ **Logs**
- Salvos em Firestore
- Apenas para auditoria
- Podem ser deletados após 30 dias

---

## 📱 PRÓXIMAS FEATURES

- [ ] Dashboard com gráficos de sucesso/erro
- [ ] Exportação de logs em CSV
- [ ] Webhooks para notificação
- [ ] Reprocessamento automático de falhas
- [ ] Suporte para múltiplos usuários
- [ ] Documentação de erro aprimorada

---

## 📞 DÚVIDAS?

Consulte:
1. **TECHNICAL.md** - Arquitetura técnica
2. **FLUXO-SISTEMA-FRONTEND.md** - Este arquivo
3. **Logs na tela** - Mensagens detalhadas
4. **Console do navegador (F12)** - Erros do JavaScript
5. **Firebase Console** - Status dos serviços

---

**Última atualização:** 28/01/2026  
**Status:** ✅ PRONTO PARA TESTE  
