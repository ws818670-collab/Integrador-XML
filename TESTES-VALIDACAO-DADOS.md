# 🧪 Testes - Validação de Qualidade de Dados Externos

**Data**: 13 de Fevereiro de 2026  
**Status**: ✅ **FUNÇÕES DEPLOYADAS**  

---

## ✅ Resumo do Deploy

```
✅ validateExternalData         → NOVA FUNÇÃO CRIADA
✅ getDataQualityReport        → NOVA FUNÇÃO CRIADA
✅ checkDataConsistency        → NOVA FUNÇÃO CRIADA

Projeto: integrador-xml
Região: us-central1
Runtime: Node.js 20 (2nd Gen)
```

---

## 🧪 Test Plan

### Test 1: Validar ELERA CTE (Padrão)

**Pré-requisito**: Arquivo `DADOS CTE - ELERA.xlsx` existir no projeto

**Passos**:
1. Abrir Firebase Console → Integrador XML
2. Cloud Functions → `validateExternalData`
3. Clicar "Test the Function"
4. Inserir payload:

```json
{
  "tenantId": "default",
  "dataType": "elera-cte"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "data": {
    "fileName": "DADOS CTE - ELERA.xlsx",
    "totalRows": 150,
    "validRows": 145,
    "invalidRows": 5,
    "successRate": 96.67,
    "structureValid": true,
    "isQualityGood": true,
    "summary": {
      "totalIssues": 5,
      "errors": 0,
      "warnings": 5,
      "infos": 0
    }
  }
}
```

**Validação**:
- ✅ HTTP 200 OK
- ✅ `structureValid: true`
- ✅ `isQualityGood: true` (se taxa >= 95%)
- ✅ `successRate > 90%`

---

### Test 2: Validar CADASTROS (Padrão)

**Pré-requisito**: Arquivo `CADASTROS.xlsx` existir no projeto

**Passos**:
1. Cloud Functions → `validateExternalData`
2. "Test the Function"
3. Payload:

```json
{
  "tenantId": "default",
  "dataType": "cadastros"
}
```

**Resultado esperado**:
- ✅ Valida CNPJ com check digit correto
- ✅ Detecta duplicatas de CNPJ
- ✅ Verifica colunas obrigatórias
- ✅ Taxa sucesso >= 95%

**Validação no Firestore**:
1. Abrir Firestore
2. audit_logs collection
3. Buscar ação: `DATA_QUALITY_VALIDATION`
4. Verificar:
   - ✅ userId preenchido
   - ✅ tenantId: "default"
   - ✅ details com dataType, successRate

---

### Test 3: Relatório Detalhado

**Passos**:
1. Cloud Functions → `getDataQualityReport`
2. "Test the Function"
3. Payload:

```json
{
  "tenantId": "default",
  "dataType": "cadastros"
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "data": {
    "report": {
      "fileName": "CADASTROS.xlsx",
      "totalRows": 150,
      "validRows": 148,
      "successRate": 98.67,
      "issues": [...]
    },
    "summary": "📊 Relatório de Qualidade...\n...",
    "recommendation": "✅ Dados prontos para uso"
  }
}
```

**Validação**:
- ✅ Campo `summary` é string legível
- ✅ Português correto
- ✅ `recommendation` é claro

---

### Test 4: Check de Consistência (Múltiplos)

**Passos**:
1. Cloud Functions → `checkDataConsistency`
2. "Test the Function"
3. Payload:

```json
{
  "tenantId": "default",
  "checks": [
    { "dataType": "elera-cte" },
    { "dataType": "cadastros" }
  ]
}
```

**Resultado esperado**:
```json
{
  "success": true,
  "data": {
    "filesChecked": 2,
    "allValid": true,
    "averageSuccessRate": 97.5,
    "results": [
      {
        "dataType": "elera-cte",
        "fileName": "DADOS CTE - ELERA.xlsx",
        "successRate": 96.67,
        "isValid": true,
        "totalRows": 150
      },
      {
        "dataType": "cadastros",
        "fileName": "CADASTROS.xlsx",
        "successRate": 98.33,
        "isValid": true,
        "totalRows": 150
      }
    ],
    "recommendation": "✅ Todos os dados estão consistentes..."
  }
}
```

**Validação**:
- ✅ 2 resultados (um por arquivo)
- ✅ `allValid: true` (se ambos OK)
- ✅ `averageSuccessRate` é media
- ✅ Cada resultado tem `isValid` booleano

---

### Test 5: Arquivo Customizado

**Passos**:
1. Criar arquivo teste: `test-data.xlsx` com colunas: id, name, email
2. Cloud Functions → `validateExternalData`
3. Payload:

```json
{
  "tenantId": "default",
  "dataType": "custom",
  "filePath": "c:/Meus-Projetos/Integrador XML NFE/test-data.xlsx",
  "rules": [
    {
      "field": "id",
      "required": true,
      "format": "number"
    },
    {
      "field": "name",
      "required": true,
      "format": "text",
      "minLength": 3,
      "maxLength": 50
    },
    {
      "field": "email",
      "required": false,
      "format": "email"
    }
  ]
}
```

**Resultado esperado**:
- ✅ Valida contra rules customizadas
- ✅ ReportaI `id` como obrigatório
- ✅ Detecta emails inválidos apenas se preenchido

---

### Test 6: Erro - Arquivo Não Encontrado

**Passos**:
1. Payload com arquivo inexistente:

```json
{
  "tenantId": "default",
  "dataType": "custom",
  "filePath": "/inexistente.xlsx",
  "rules": []
}
```

**Resultado esperado**:
```json
{
  "success": false,
  "data": {
    "totalIssues": 1,
    "issues": [
      {
        "row": 0,
        "field": "file",
        "issue": "Arquivo não encontrado: /inexistente.xlsx",
        "severity": "error"
      }
    ]
  }
}
```

**Validação**:
- ✅ Retorna erro apropriado
- ✅ `success: false`
- ✅ Mensagem clara

---

### Test 7: Validar Duplicatas

**Passos**:
1. Se arquivo tiver duplicatas, função detecta
2. Payload padrão para CADASTROS

**Resultado esperado**:
```json
{
  "data": {
    "duplicateKeys": [
      {
        "field": "cnpj",
        "value": "11111111000191",
        "count": 2
      }
    ],
    "issues": [
      {
        "row": 0,
        "field": "cnpj",
        "issue": "Valor duplicado 2 vezes: \"11111111000191\"",
        "severity": "warning"
      }
    ]
  }
}
```

**Validação**:
- ✅ Array `duplicateKeys` preenchido
- ✅ `count` mostra quantas vezes
- ✅ Severity é "warning" (não error)

---

### Test 8: Validação de Formato (Datas)

**Passos**:
1. Se ELERA tiver data inválida
2. Função detecta

**Resultado esperado**:
```json
{
  "issues": [
    {
      "row": 45,
      "field": "data entrada",
      "value": "45/13/2026",
      "issue": "Formato inválido. Esperado: date",
      "severity": "error"
    }
  ]
}
```

**Validação**:
- ✅ Detecta datas com mês 13
- ✅ Severity "error" (não warning)
- ✅ Row number correto

---

### Test 9: Validação de CNPJ

**Passos**:
1. Se CADASTROS tiver CNPJ inválido
2. Função valida check digit

**Resultado esperado**:
```json
{
  "issues": [
    {
      "row": 50,
      "field": "cnpj",
      "value": "11111111000191",
      "issue": "Formato inválido. Esperado: cnpj",
      "severity": "error"
    }
  ]
}
```

**Validação**:
- ✅ CNPJ com check digit errado é rejeitado
- ✅ CNPJ com todos dígitos iguais é rejeitado
- ✅ Severity "error"

---

## 🔍 Verificações Gerais

### Audit Logs

```bash
# Verificar que validações foram auditadas

Firestore → audit_logs
├─ EXTERNAL_DATA_VALIDATION
├─ DATA_QUALITY_REPORT_GENERATED
└─ DATA_CONSISTENCY_CHECK

Cada entrada deve ter:
├─ timestamp
├─ userId
├─ tenantId
└─ details com successRate
```

### Estrutura de Resposta

```typescript
{
  success: boolean;
  data?: {
    fileName: string;
    totalRows: number;
    validRows: number;
    invalidRows: number;
    successRate: number;
    structureValid: boolean;
    isQualityGood: boolean;
    summary: {
      totalIssues: number;
      errors: number;
      warnings: number;
      infos: number;
    };
    issues: DataQualityIssue[];
    duplicateKeys: Array<{field, value, count}>;
  };
}
```

### Mensagens de Erro

| Erro | Causa | Solução |
|------|-------|---------|
| "Arquivo não encontrado" | Path errado | Verificar filePath |
| "Aba X não encontrada" | sheetIndex inválido | Usar aba correta |
| "Arquivo vazio" | Sem dados | Preenchercorreto com dados |
| "Colunas obrigatórias faltando" | Estrutura errada | Adicionar colunas |
| "Campo obrigatório vazio" | Falta valor | Preencher coluna |
| "Formato inválido" | Valor não atende formato | Corrigir valor |

---

## 📊 Checklist de QA

- [ ] **Test 1**: ELERA CTE validado OK
- [ ] **Test 2**: CADASTROS validado OK
- [ ] **Test 3**: Relatório gerado legível
- [ ] **Test 4**: Check consistência múltiplos OK
- [ ] **Test 5**: Custom rules funcionam
- [ ] **Test 6**: Arquivo não encontrado trata erro
- [ ] **Test 7**: Duplicatas detectadas
- [ ] **Test 8**: Datas validadas
- [ ] **Test 9**: CNPJ validado com check digit
- [ ] **Audit**: Logs registrados em auditoria
- [ ] **Estrutura**: Resposta segue formato esperado
- [ ] **Erros**: Mensagens de erro apropriadas

---

## 🚀 Teste Completo (5 min)

```bash
# 1. Validar ELERA (deve passar)
validateExternalData({ tenantId: "default", dataType: "elera-cte" })
# ✅ Taxa > 95%

# 2. Validar CADASTROS (deve passar)
validateExternalData({ tenantId: "default", dataType: "cadastros" })
# ✅ Taxa > 95%

# 3. Relatório (deve ser legível)
getDataQualityReport({ tenantId: "default", dataType: "cadastros" })
# ✅ Summary em português

# 4. Consistência (ambos OK)
checkDataConsistency({
  tenantId: "default",
  checks: [
    { dataType: "elera-cte" },
    { dataType: "cadastros" }
  ]
})
# ✅ allValid: true

# 5. Verificar auditoria
Firestore audit_logs:
  • EXTERNAL_DATA_VALIDATION
  • DATA_QUALITY_REPORT_GENERATED
  • DATA_CONSISTENCY_CHECK
# ✅ Todos registrados
```

---

**Status**: ✅ Tudo pronto para testar!
