# Fluxo Completo: Credenciais → Firebase → Integração Avalara

## 📋 Resumo do Processo

1. **Front-end (React)** ← Você insere credenciais Avalara
2. **Firebase Firestore** ← Credenciais são salvas automaticamente
3. **Script Node.js** ← Lê credenciais do Firestore e executa integração
4. **Avalara API** ← Documento é enviado e processado

---

## 🚀 Como Usar

### Passo 1: Inserir Credenciais no Front-End

1. Inicie o servidor React:
```bash
cd hosting
npm run dev
```

2. Abra `http://localhost:5174` no navegador

3. Preencha o formulário de credenciais:
   - **Client ID** (obtido em https://www.avalara.com.br/)
   - **Client Secret** (obtido em https://www.avalara.com.br/)
   - **Ambiente**: Selecione `🧪 Sandbox` ou `🚀 Produção`

4. Clique em **"✔️ Salvar Credenciais"**

   - ✅ Token é validado com Avalara
   - ✅ Credenciais são salvas no Firestore automaticamente
   - ✅ Mensagem de sucesso aparece

### Passo 2: Converter XML para JSON

Execute este comando para converter:
```bash
node EXECUTAR-CONVERSAO-DIRETA.js
```

**Resultado**: 
- Arquivo `Mapping/JSON-CONVERTIDO.json` é criado
- Estrutura é validada:
  - ✅ `parceiro.endereco` é string (não objeto)
  - ✅ `dataEmissao` no root (não em `datas`)
  - ✅ `cfop` é string (não objeto)

### Passo 3: Enviar para Avalara

Execute este comando para integrar:
```bash
node INTEGRAR-AVALARA-FIREBASE.js
```

**O script vai**:
1. 📖 Ler credenciais do Firestore (salvas no passo 1)
2. 🔑 Autenticar com Avalara
3. 🚀 Enviar documento JSON
4. 💾 Salvar resposta em arquivo e Firestore

---

## 📁 Arquivos Gerados

```
Mapping/
├── JSON-CONVERTIDO.json          ← JSON pronto para Avalara
└── RESPOSTA-AVALARA-2025-01-28.json  ← Resposta da Avalara
```

Firestore:
```
credentials/
└── avalara  ← Suas credenciais salvas
    
integration_responses/  ← Histórico de integrações
├── doc1...
├── doc2...
└── ...
```

---

## 🔐 Segurança

- ✅ Credenciais salvas **apenas no Firestore** (não em arquivo local)
- ✅ Firebase Rules garantem que apenas você pode acessar
- ✅ Token é gerado a cada execução (nunca armazenado)
- ✅ Client Secret não é logado em console

---

## 🛠️ Troubleshooting

### "Credencial não encontrada no Firestore"
→ Insira as credenciais no front-end primeiro

### "Falha na autenticação com Avalara"
→ Verifique Client ID e Client Secret

### "JSON-CONVERTIDO.json não encontrado"
→ Execute `node EXECUTAR-CONVERSAO-DIRETA.js` antes

### "Erro ao conectar Firebase"
→ Verifique se `account service key.json` existe

---

## 📊 Monitoramento

As respostas são salvas no Firestore em:
```
Collections → integration_responses
```

Cada documento contém:
- `timestamp` - Data/hora da integração
- `statusCode` - HTTP status (200/201 = sucesso)
- `response` - Dados retornados pela Avalara
- `success` - true/false
- `error` - true se houve erro

---

## 🎯 Exemplo Completo

```bash
# Terminal 1: Inicie o front-end
cd hosting && npm run dev

# Navegador: Insira credenciais em http://localhost:5174

# Terminal 2: Converta XML
node EXECUTAR-CONVERSAO-DIRETA.js

# Resultado:
# ✅ ESTRUTURA CORRETA!
# ✅ JSON CONVERTIDO COM SUCESSO!

# Terminal 2: Integre com Avalara
node INTEGRAR-AVALARA-FIREBASE.js

# Resultado:
# ✅ SUCESSO! Documento enviado para Avalara
# 📊 Resposta da API:
# { status: "success", ... }
# 💾 Resposta salva em: ./Mapping/RESPOSTA-AVALARA-2025-01-28.json
```

---

## 📝 Notas

- As credenciais são **permanentes** - você não precisa inserir novamente
- Múltiplos XMLs podem ser convertidos com as mesmas credenciais
- Histórico completo de integrações fica no Firestore
- Use o Firestore Console para monitorar em tempo real

---

**Pronto! Agora você tem um fluxo completo e seguro de integração com Avalara!** 🎉
