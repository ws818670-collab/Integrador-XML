# Exemplo de Teste Manual

Guia passo-a-passo para testar o sistema localmente.

## Ambiente Sandbox (Recomendado)

### 1. Preparar Credenciais

1. Criar conta em: https://avalara.sandbox.com.br/
2. Criar aplicação (OAuth 2.0)
3. Copiar `Client ID` e `Client Secret`

### 2. Preparar XML de Teste

NFe Modelo 55 mínimo (use um arquivo real ou gere em: https://www.nfe.fazenda.gov.br/):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<NFe>
  <infNFe Id="NFe35200601887659000177550010000000011234567890">
    <ide>
      <cUF>35</cUF>
      <natOp>Venda</natOp>
      <mod>55</mod>
      <serie>1</serie>
      <nNF>1</nNF>
      <dEmi>2020-06-01</dEmi>
      <dSaiEnt>2020-06-01</dSaiEnt>
    </ide>
    <emit>
      <CNPJ>01887659000177</CNPJ>
      <xNome>Empresa Teste LTDA</xNome>
    </emit>
    <dest>
      <CNPJ>04823979000187</CNPJ>
      <xNome>Empresa Compradora LTDA</xNome>
    </dest>
  </infNFe>
</NFe>
```

Salvar em: `functions/test-data/nfe-55/test-nfe.xml`

### 3. Iniciar Ambiente Local

```bash
npm run dev
```

Vai abrir:
- UI React: http://localhost:3000
- Firebase Emulator UI: http://localhost:4000
- Functions: http://localhost:5001

### 4. Configurar Credenciais na UI

1. Abrir http://localhost:3000
2. Preencher:
   - **Client ID**: Cole do passo 1
   - **Client Secret**: Cole do passo 1
   - **Ambiente**: Sandbox (Teste)
3. Clique "Salvar Credenciais"
4. Ver indicador "🧪 Sandbox" aparecer

### 5. Executar Integração

1. **Modelo**: Selecione "NFe 55"
2. Clique "▶️ Executar Agora"
3. **Espere**: Sistema vai:
   - ✅ Ler XML
   - ✅ Validar estrutura
   - ✅ Converter para JSON
   - ✅ Autenticar no Avalara
   - ✅ Enviar documento
   - ✅ Fazer polling (até 30 tentativas)

### 6. Resultado

#### Se Sucesso ✅
```
Status: Sucesso
Arquivo: test-nfe.xml
Modelo: 55
Integration ID: {uuid}
```

Aparece em "Histórico de Integrações" com:
- ✅ Status
- Data/hora
- Link do integration ID

#### Se Erro ❌
```
Status: Falha
Erro: [mensagem detalhada]
```

Opções:
- "Ver erro": Detalhe do erro
- "Reprocessar": Tenta novamente

## Teste de Ambiente Divergente

Simular aviso de divergência:

### 1. Configurar Sandbox

- Client ID/Secret **Sandbox**
- Ambiente: **Sandbox**

### 2. Tentar Enviar com Production

1. Mudar UI de **Sandbox** → **Production**
2. Clicar "▶️ Executar Agora"
3. **Alerta aparece**: "⚠️ Aviso: Você está prestes a enviar para o ambiente de PRODUÇÃO"
4. Clicar "Cancelar" ou "OK"
5. Se cancelar, nada acontece
6. Se OK, tenta enviar (vai falhar pois credenciais são sandbox)

## Teste de Reprocessamento

### 1. Executar integração (vai falhar propositalmente)

1. Usar arquivo XML **inválido** ou **vazio**
2. Clicar "▶️ Executar Agora"
3. Vê status **❌ Falha**
4. Erro aparece em "Ver erro"

### 2. Reprocessar

1. Em "Histórico", linha da falha
2. Clique "Reprocessar"
3. Sistema tenta novamente com mesmo arquivo
4. Se agora sucesso, status muda para ✅

## Teste de Logs

### 1. Executar múltiplas integrações

```bash
# Terminal 1: Keep dev running
npm run dev

# Terminal 2: Enviar XMLs múltiplos
for i in {1..5}; do
  curl -X POST http://localhost:5001/project/us-central1/processXMLManual \
    -d '{"modelo":"55","filePath":"nfe-55/test'$i'.xml"}'
  sleep 2
done
```

### 2. Verificar Logs na UI

- Filtrar por modelo (55, 57)
- Ordenação automática (mais recentes primeiro)
- 100 últimos registros carregados

## Teste de Storage (Firebase Emulator)

### 1. Abrir UI do Emulator

```
http://localhost:4000
```

### 2. Ver XMLs Enviados

- Firestore → `nfe-55` e `nfe-57` folders
- Cada XML listado com metadata
- Deletar XMLs de teste após usar

## Teste de Firestore

### 1. Abrir Firestore Emulator

```
http://localhost:4000
```

### 2. Ver Collections

**credentials/{uid}**
```json
{
  "clientId": "seu-id",
  "environment": "sandbox",
  "lastTokenAt": "2024-01-13T14:30:00Z",
  "updatedAt": "2024-01-13T14:30:00Z"
}
```

**integration_logs**
```json
{
  "fileName": "test-nfe.xml",
  "modelo": "55",
  "status": "success",
  "integrationId": "uuid-xxx",
  "createdAt": "2024-01-13T14:30:00Z",
  "updatedAt": "2024-01-13T14:35:00Z"
}
```

## Teste de Timeout/Polling

### 1. Simular Polling Longo

Editar `functions/src/services/avalaraFiscalService.ts`:

```typescript
// Alterar para testar timeouts
await fiscalService.pollIntegrationStatus(integrationId, 3, 5000); // 3 tentativas, 5s
```

### 2. Recompilar

```bash
npm run build
```

### 3. Executar novamente

Vai fazer polling mais rápido (útil para debug).

## Teste de Erro de Autenticação

### 1. Injetar Credencial Inválida

Na UI, preencher:
- Client ID: `invalid-id`
- Client Secret: `invalid-secret`
- Clicar "Salvar Credenciais"

### 2. Tentar Executar

- Vai falhar com **401 Unauthorized**
- Mensagem: "Credenciais Avalara inválidas"

## Cleanup

### Limpar dados Emulator

```bash
rm -rf .firebase/
npm run firebase:emulate
```

### Limpar XMLs de teste

```bash
rm -rf functions/test-data/
```

### Reiniciar Tudo

```bash
npm run dev
# Ctrl+C
npm run build
npm run dev
```

## Próximos Passos

Após validar tudo localmente:

1. **Deploy para Firebase**
   ```bash
   firebase deploy
   ```

2. **Configurar Production**
   - Obter credenciais Avalara Production
   - Atualizar `.env`
   - Redeployar

3. **Alertas por Email**
   - Implementar SendGrid integration
   - Enviar alerta ao admin em caso de falha

4. **Automação (Scheduler)**
   - Habilitar Cloud Scheduler
   - Configurar intervalo (1h recomendado)

Referência completa: `TECHNICAL.md`
