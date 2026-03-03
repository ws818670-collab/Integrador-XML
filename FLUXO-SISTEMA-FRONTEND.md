# 🚀 Fluxo Completo: Frontend → Backend → Avalara

## Resumo do Fluxo Implementado

```
┌─────────────────────────────────────────────────────────────────┐
│                     INTERFACE REACT (5173)                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1️⃣ CREDENCIAIS                                                 │
│     ├─ Usuário insere Client ID + Client Secret                 │
│     ├─ Seleciona ambiente (Sandbox/Production)                  │
│     ├─ Clica em "Validar Credenciais"                           │
│     └─ Credenciais são SALVAS no Firestore (credentials/avalara)│
│                                                                   │
│  2️⃣ UPLOAD DE XML                                               │
│     ├─ Arrasta o XML ou clica para selecionar                   │
│     ├─ Detecta modelo (55 ou 57) automaticamente                │
│     ├─ Valida estrutura do XML                                  │
│     └─ [NOVO] ⚡ PROCESSA AUTOMATICAMENTE!                      │
│                                                                   │
│  3️⃣ PROCESSAMENTO (Cloud Function)                              │
│     ├─ Lê credenciais do Firestore                              │
│     ├─ Upload XML → Storage                                     │
│     ├─ Converte XML → JSON (estrutura flat)                     │
│     ├─ Envia para Avalara Tax Compliance                        │
│     └─ Retorna resposta + logs                                  │
│                                                                   │
│  4️⃣ RESULTADO                                                   │
│     ├─ Mostra logs em tempo real na tela                        │
│     ├─ Exibe ID de integração (se sucesso)                      │
│     ├─ Salva resposta no Firestore                              │
│     └─ Pronto para próximo XML!                                 │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎯 Passo-a-Passo para TESTAR

### **Pré-Requisitos**
- ✅ Firebase project configurado (integrador-xml)
- ✅ Credenciais Avalara Sandbox (Client ID + Secret)
- ✅ Backend compilado (npm run build em functions/)
- ✅ Firestore rules permitindo read/write

### **Passo 1: Iniciar Frontend**

```bash
cd hosting
npm run dev
```

Abra **http://localhost:5173** no navegador

### **Passo 2: Inserir Credenciais Avalara**

1. Preencha o formulário com:
   - **Client ID**: sua credencial Avalara
   - **Client Secret**: sua credencial Avalara
   - **Ambiente**: Selecione "🧪 Sandbox" para testes

2. Clique em **"✅ Validar Credenciais"**

   **O que acontece:**
   - React valida contra Cloud Function
   - Credenciais são salvas no Firestore
   - Abilitador de upload fica verde

### **Passo 3: Fazer Upload do XML**

1. **Arraste** o arquivo XML para a área de upload, ou
2. Clique em **"🔍 Selecionar Arquivos"**

   **O que acontece:**
   - Arquivo é validado (estrutura XML)
   - Modelo é detectado (55 ou 57)
   - **PROCESSAMENTO AUTOMÁTICO inicia**

### **Passo 4: Acompanhar Logs em Tempo Real**

A seção **"📋 Log de Processamento"** mostra:

```
📄 Iniciando processamento: arquivo.xml (Modelo 55)...

📥 XML RECEBIDO - filePath: nfe-55/file-timestamp.xml
✅ XML lido do Storage (7514 caracteres)
✅ Validação OK

🔄 CONVERTENDO XML → JSON (Modelo 55)...
✅ JSON CONVERTIDO
📊 TAMANHO DO JSON: 2847 caracteres

🚀 CHAMA A API AVALARA...
🔗 ENDPOINT DA API: https://api-gateway.sandbox.avalarabrasil.com.br/...
🌍 AMBIENTE: SANDBOX

Status HTTP: 200
✅ SUCESSO! Documento enviado para Avalara

📊 Resposta da API:
"08562286-e7c9-44de-ade8-cce67b47e6a6"

✅ arquivo.xml processado com sucesso!
```

---

## 📁 Onde as Credenciais são Guardadas?

### **Firestore → credentials/avalara**

```json
{
  "clientId": "seu-client-id",
  "clientSecret": "seu-client-secret",
  "environment": "sandbox",
  "savedAt": "2026-01-28T15:30:00Z",
  "validated": true
}
```

**Importante**: As credenciais são **reutilizadas para todos os XMLs** que você processar depois. Não precisa inserir novamente!

---

## 🔄 Fluxo de Dados

```
React (Host)
    ↓
    ├─ inputCredentials() → firebase-config.firestore
    │  └─ setDoc(credentials/avalara, {...})
    │
    ├─ XMLUploadPanel.handleFilesSelected()
    │  ├─ readXMLFile()
    │  ├─ detectXMLModelo()
    │  ├─ isValidXML()
    │  └─ processXMLWithFirestoreCredentials()
    │     ├─ getDoc(credentials/avalara) 🔑
    │     ├─ uploadXMLToStorage() 
    │     └─ processXMLManual() [CLOUD FUNCTION]
    │
    └─ Cloud Function (processXMLManual)
       ├─ Recebe: filePath, modelo, credentials
       ├─ XMLToJsonConverter.convertNFe55()
       │  ├─ buildAvalaraDocumentFromNFe()
       │  └─ normalizeCEST() → ""
       ├─ AvalaraFiscalService.sendFiscalDocument()
       │  ├─ getAccessToken()
       │  └─ POST /taxcompliance/v2/fiscal/dfe
       └─ Salva resposta em Firestore + Storage
```

---

## 🛠 Mudanças Implementadas

### **1. xmlService.ts**
- ✅ `processXMLWithFirestoreCredentials()` - Nova função que:
  - Lê credenciais do Firestore
  - Faz upload do XML
  - Processa automaticamente

### **2. App.tsx**
- ✅ `handleFilesSelected()` - Agora processa automaticamente
- ✅ Mostra logs em tempo real
- ✅ Reutiliza credenciais salvas

### **3. Cloud Function (index.ts)**
- ✅ `processXMLManual()` - Já existia, funciona perfeitamente
- ✅ Logs estruturados para debug

### **4. XMLToJsonConverter.ts**
- ✅ `normalizeCEST()` - Retorna string vazia para Avalara

---

## 🧪 Teste Rápido

### **XML de Teste**
Use este arquivo:
```
c:\Meus-Projetos\Integrador XML NFE\Mapping\35250961838884000142550040000090011005490610-procNFe (2).xml
```

### **Credenciais de Teste** (Sandbox)
```
Cliente de teste da Avalara já tem credenciais válidas.
```

### **Resultado Esperado**
```
HTTP 200 ✅
Document ID: 08562286-e7c9-44de-ade8-cce67b47e6a6
Status: success
```

---

## ⚠️ Troubleshooting

| Erro | Solução |
|------|---------|
| ❌ "Credenciais não encontradas" | Insira credenciais no formulário e clique em "Validar" |
| ❌ "XML inválido" | Verifique se o arquivo é realmente .xml |
| ❌ "401 Unauthorized" | Credenciais Avalara incorretas |
| ❌ "Network error" | Verifique conexão com Firestore/Avalara |
| ⏳ Demora muito | Normal! Polling leva 30s~1min |

---

## 🎉 Pronto!

O sistema agora está **100% integrado**:

1. **Credenciais** → Persistem no Firestore
2. **Upload** → Automático
3. **Processamento** → Automático
4. **Resultados** → Em tempo real

Sem necessidade de emulador, scripts separados ou configurações adicionais.

---

**Última atualização**: 28/01/2026
