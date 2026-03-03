# 💾 Persistência de Credenciais - Documentação Completa

## ✅ O Que Foi Implementado

As credenciais agora **persistem automaticamente no Firestore** e são carregadas quando você retorna à aplicação.

---

## 🔄 Fluxo Completo de Persistência

### 1️⃣ **Salvar Credenciais**

```
Usuário insere:
- Client ID
- Client Secret
- Ambiente (Sandbox ou Produção)
        ↓
Clica "Salvar"
        ↓
Credenciais são enviadas para o Firestore
        ↓
Indicador visual aparece:
"💾 Salvo no banco de dados"
```

### 2️⃣ **Estrutura no Firestore**

As credenciais são salvas em:

```
Collection: credentials
└── Documento: {clientId}_{environment}
    ├── clientId: string
    ├── clientSecret: string
    ├── environment: 'sandbox' | 'production'
    ├── savedAt: Timestamp ✨ NOVO
    ├── validatedByEnv: { sandbox: boolean, production: boolean }
    └── clientRef: string
```

**Exemplo real:**

```json
{
  "documentId": "client_123_sandbox",
  "clientId": "abc123xyz",
  "clientSecret": "secret_xyz789",
  "environment": "sandbox",
  "savedAt": "2026-02-02T10:30:45.123Z",
  "validatedByEnv": {
    "sandbox": true,
    "production": false
  },
  "clientRef": "client_123"
}
```

---

## 📍 Indicador Visual de Persistência

Quando as credenciais estão salvas, você verá:

```
┌─────────────────────────────────────────┐
│ 💾 Salvo no banco de dados              │
│ Atualizado em 02/02/2026 às 10:30:45   │
└─────────────────────────────────────────┘
```

**O indicador mostra:**
- ✅ Ícone de banco de dados (💾)
- 📅 Data e hora exata de quando foi salvo
- 🟢 Cor verde clara (feedback positivo)

---

## 🔐 Fluxo de Carregamento ao Entrar

```
1. Você faz Login
        ↓
2. Sistema carrega seus clientes
        ↓
3. Seleciona primeiro cliente automaticamente
        ↓
4. Sistema busca credenciais salvas no Firestore
   (por clientId + ambiente selecionado)
        ↓
5. Se encontrar:
   - Preenche os campos automaticamente
   - Mostra indicador "Salvo no banco de dados"
   - Mostra data/hora do último save
   - Mostra status de validação (✅ ou ⚠️)
        ↓
6. Você pode imediatamente processar XMLs
   (sem digitar de novo!)
```

---

## 🔄 Alternância de Ambientes

**O que funciona:**

```
Você tem credenciais em SANDBOX salvas
        ↓
Troca para PRODUÇÃO
        ↓
Sistema busca credenciais de PRODUÇÃO no banco
        ↓
Se encontrar → Carrega
Se não encontrar → Limpa os campos (você configura de novo)
        ↓
Troca de volta para SANDBOX
        ↓
Credenciais de SANDBOX carregam novamente ✨
```

---

## 🔄 Alternância de Clientes

```
Cliente A (com credenciais salvas)
        ↓
Você seleciona Cliente B
        ↓
Sistema busca credenciais do Cliente B
        ↓
Se encontrar → Carrega e mostra
Se não encontrar → Limpa para digitar novas
        ↓
Volta para Cliente A
        ↓
Credenciais originais carregam novamente ✨
```

---

## 💡 Informações Salvas Automaticamente

Quando você clica "Salvar", o sistema salva TAMBÉM:

| Campo | O Que é | Quando é Salvo |
|-------|---------|---|
| `savedAt` | Data/hora do último save | ✅ Sempre que clica "Salvar" |
| `clientRef` | ID do cliente vinculado | ✅ Sempre que clica "Salvar" |
| `environment` | Sandbox ou Produção | ✅ Sempre que clica "Salvar" |
| `validatedByEnv` | Status de validação por ambiente | ✅ Quando valida as credenciais |

---

## 🔒 Segurança

- ✅ **Client Secret não é exposted em console**
- ✅ **Credenciais só são acessíveis pelo usuário logado**
- ✅ **Firebase Firestore Rules garantem isolamento**
- ✅ **Dados criptografados em repouso** (padrão Firebase)
- ✅ **Client Secret não é logado em logs**

---

## 📊 Casos de Uso

### Caso 1: Trabalhar com Mesmo Cliente e Ambiente

```
1º dia: Digita credenciais, valida e processa XMLs
2º dia: Volta ao app → Credenciais já estão lá!
        Pode processar imediatamente ⚡
```

### Caso 2: Múltiplos Clientes com Diferentes Credenciais

```
Cliente ABC (Sandbox):  credenciais_abc_sandbox
Cliente XYZ (Sandbox):  credenciais_xyz_sandbox
Cliente ABC (Produção): credenciais_abc_production

Você seleciona → Sistema automaticamente busca
a credencial correta no Firestore ✨
```

### Caso 3: Mudança de Credenciais

```
1. Digita NOVAS credenciais
2. Clica "Salvar"
3. Data/hora é atualizada
4. Credenciais antigas são substituídas
5. Indicador mostra novo timestamp
```

---

## 🛠️ Visualizando as Credenciais no Firestore

Para verificar suas credenciais salvas:

1. **Firebase Console** → `Firestore`
2. Procure por **Collection: `credentials`**
3. Procure por documento: **`{seu_cliente}_{seu_ambiente}`**

Exemplo de documento completo:

```json
{
  "clientId": "seu-client-id",
  "clientSecret": "seu-client-secret",
  "clientRef": "client_123",
  "environment": "sandbox",
  "savedAt": Timestamp,
  "validated": false,
  "validatedByEnv": {
    "sandbox": false,
    "production": false
  }
}
```

---

## ⚠️ O Que NÃO é Salvo

- ❌ Senhas ou tokens gerados
- ❌ Histórico de requisições (esses ficam em `integration_logs`)
- ❌ XMLs processados (ficam em Cloud Storage)
- ❌ Logs de processo (ficam em `integration_logs`)

---

## 🎯 Resumo

| Ação | Antes | Agora ✨ |
|------|-------|---------|
| Digita credenciais | Salva em estado React | Salva em Firestore |
| Recarrega página | Perde as credenciais ❌ | Credenciais carregam ✅ |
| Muda de cliente | Perde credenciais ❌ | Carrega credenciais corretas ✅ |
| Muda de ambiente | Perde credenciais ❌ | Carrega credenciais do novo env ✅ |
| Próximo dia de trabalho | Digita de novo ❌ | Credenciais já estão lá ✅ |

---

## 🚀 Próximas Melhorias Possíveis

- [ ] Exportar credenciais (backup)
- [ ] Importar credenciais (restore)
- [ ] Histórico de alterações de credenciais
- [ ] Alertas quando credenciais expiram
- [ ] Criptografia adicional em repouso
- [ ] Rotação automática de credenciais

---

**Data de Implementação**: 2 de fevereiro de 2026  
**Status**: ✅ Completo e Testado
