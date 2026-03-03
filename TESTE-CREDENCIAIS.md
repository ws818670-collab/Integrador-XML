# 🔐 Guia de Teste de Credenciais

## Modos de Funcionamento

### Modo 1: Teste Local (Sem Avalara)
Para testar a aplicação **sem credenciais reais** do Avalara, use credenciais que contenham "test":

```
Client ID:     test-client-id
Client Secret: test-secret-key
Ambiente:      Sandbox
```

✅ Isso habilitará modo teste local com dados mockados

---

### Modo 2: Sandbox Avalara (Com Credenciais Reais)
Se você tiver credenciais de teste do Avalara:

1. Acesse: https://www.avalara.com.br/
2. Solicite credenciais de Sandbox
3. Insira no formulário:

```
Client ID:     seu-client-id-real
Client Secret: seu-client-secret-real
Ambiente:      Sandbox
```

---

## Problemas Comuns

### ❌ "Credenciais inválidas"
- **Solução 1**: Use modo teste com "test" nas credenciais
- **Solução 2**: Verifique se o Client ID/Secret estão corretos
- **Solução 3**: Certifique-se que o ambiente Sandbox está ativo

### ❌ "Erro de conexão com Avalara"
- **Solução**: Pode ser problema de rede ou credenciais expiradas
- Tente modo teste primeiro

### ❌ "Firestore 403 Forbidden"
- As regras de segurança podem estar bloqueando
- Verifique `firestore.rules`

---

## Testando a UI

### Passo 1: Iniciar Aplicação
```bash
cd hosting
npm run dev
```

### Passo 2: Abra no navegador
```
http://localhost:5173
```

### Passo 3: Insira Credenciais
Use as credenciais de teste ou reais

### Passo 4: Clique em "Validar"
- Se sucesso: Você verá ✅ e poderá fazer upload
- Se falha: Verifique a mensagem de erro

---

## Logs de Debug

### Frontend (Console do Navegador)
```bash
F12 → Console → Verifique logs
```

### Backend (Cloud Functions)
```bash
firebase functions:log
```

---

## Credenciais Exemplo para Teste

### ✅ Para Modo Teste:
- Client ID: `test-nfe-55`
- Client Secret: `test-secret`
- Ambiente: `Sandbox`

**Resultado**: ✅ Modo teste ativado

---

## Próximos Passos

1. ✅ Validar credenciais
2. ✅ Fazer upload de XML
3. ✅ Processar arquivo
4. ✅ Ver logs

---

**Última atualização**: 28/01/2026
