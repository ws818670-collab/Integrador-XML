# 🔍 [P2] Validação de Qualidade de Dados Externos

**Data**: 13 de Fevereiro de 2026  
**Fase**: P2 (Enhancement Pós-Modernização)  
**Status**: ✅ **IMPLEMENTADO E DEPLOYADO**  

---

## 🎯 Objetivo

Validar planilhas/dados auxiliares (ELERA, CADASTROS, etc) **antes de aplicar mapeamento**, garantindo qualidade, integridade estrutural e consistência dos dados.

---

## ✨ Funcionalidades

### 1️⃣ Validar Arquivo Externo

```typescript
validateExternalData({
  tenantId: "default",
  dataType: "cadastros",           // 'elera-cte', 'cadastros', ou 'custom'
  filePath?: "path/to/file.xlsx"   // Opcional (usa padrão se não informado)
  rules?: [...]                    // Obrigatório apenas para 'custom'
})

Retorna:
- arquivo validado ✓/✗
- taxa de sucesso (%)
- problemas encontrados
- recomendação se usar ou não
```

### 2️⃣ Obter Relatório Detalhado

```typescript
getDataQualityReport({
  tenantId: "default",
  dataType: "cadastros",
  filePath?: "path/to/file.xlsx"
})

Retorna:
- relatório completo em texto legível
- detalhes de cada problema
- estatísticas por tipo de erro
- recomendação clara
```

### 3️⃣ Checar Consistência Entre Dados

```typescript
checkDataConsistency({
  tenantId: "default",
  checks: [
    { dataType: "elera-cte" },
    { dataType: "cadastros" }
  ]
})

Retorna:
- validação de múltiplos arquivos
- taxa de sucesso média
- recomendação se usar tudo junto
```

---

## 📊 O Que É Validado

### Para ELERA CTE (`elera-cte`)

Arquivo: **DADOS CTE - ELERA.xlsx**

```
✓ Coluna "Número NF"
  ├─ Obrigatório
  ├─ Formato: número (1-10 dígitos)
  └─ Sem duplicatas

✓ Coluna "Data Entrada"
  ├─ Obrigatório
  ├─ Formato: data (YYYY-MM-DD ou DD/MM/YYYY)
  └─ Datas válidas

✓ Coluna "CFOP"
  ├─ Obrigatório
  ├─ Formato: número 4 dígitos (ex: 5102)
  └─ Começando com 1-9
```

### Para CADASTROS

Arquivo: **CADASTROS.xlsx**

```
✓ Coluna "CNPJ"
  ├─ Obrigatório
  ├─ Formato: CNPJ válido (14 dígitos)
  ├─ Sem duplicatas
  └─ Algoritmo check digit

✓ Coluna "Código Empresa"
  ├─ Obrigatório
  ├─ Texto (1-50 caracteres)
  └─ Sem valores vazios

✓ Coluna "Estabelecimento"
  ├─ Obrigatório
  ├─ Texto (1-50 caracteres)
  └─ Sem valores vazios
```

### Para Custom

Você especifica regras:

```typescript
const rules = [
  {
    field: "id",
    required: true,
    format: "number",
    customValidator: (val) => val > 0
  },
  {
    field: "email",
    required: false,
    format: "email"
  },
  {
    field: "data",
    required: true,
    format: "date"
  }
];
```

---

## 🎓 Validações Suportadas

| Validação | Descrição | Aplicável |
|-----------|-----------|-----------|
| **Estrutura** | Arquivo válido, abas existem | Todos |
| **Colunas obrigatórias** | Todas as colunas necessárias existem | Todos |
| **Campo obrigatório** | Valores vazios não permitidos | Todos |
| **Formato** | date, cnpj, number, email, text | Todos |
| **Comprimento** | Min/max de caracteres | Todos |
| **Padrão** | Regex customizado | Todos |
| **Validação custom** | Função JS customizada | Todos |
| **Duplicatas** | Não permite valores repetidos | Todos |
| **CNPJ válido** | Check digit algoritmo | CADASTROS |
| **Datas válidas** | Datas reais (não mês 13, etc) | ELERA |

---

## 📈 Taxa de Sucesso

Sistema classifica a qualidade:

| Taxa | Status | Ação Recomendada |
|------|--------|-----------------|
| **100%** | ✅ Excelente | Usar imediatamente |
| **95-99%** | ✅ Bom | Usar (revisar avisos) |
| **80-94%** | ⚠️ Aceitável | Usar com cautela |
| **< 80%** | ❌ Ruim | **NÃO usar** - corrigir |
| **Erros encontrados** | ❌ Crítico | **NÃO usar** - resolver |

---

## 🚀 Como Usar

### Opção 1: Firebase Console (Mais Fácil)

```
1. Abrir Firebase Console
2. Cloud Functions
3. Clique em "validateExternalData"
4. "Test the Function"
5. Preencha payload:
```

```json
{
  "tenantId": "default",
  "dataType": "cadastros"
}
```

```
6. "Call"
7. Ver resultado em segundos
```

### Opção 2: Via Código (Frontend)

```typescript
import { httpsCallable } from "firebase/functions";

const validateData = httpsCallable(functions, "validateExternalData");

const result = await validateData({
  tenantId: "default",
  dataType: "cadastros"
});

console.log(result.data);
// {
//   fileName: "CADASTROS.xlsx",
//   totalRows: 150,
//   validRows: 148,
//   invalidRows: 2,
//   successRate: 98.67,
//   structureValid: true,
//   isQualityGood: true,
//   issues: [...]
// }
```

### Opção 3: Relatório Detalhado

```typescript
const getReport = httpsCallable(functions, "getDataQualityReport");

const result = await getReport({
  tenantId: "default",
  dataType: "cadastros"
});

console.log(result.data.summary);
// Texto legível em português:
// 📊 Relatório de Qualidade de Dados
// Arquivo: CADASTROS.xlsx
// Data: 13/02/2026 15:45
//
// 📈 Estatísticas:
//   • Total de linhas: 150
//   • Linhas válidas: 148
//   • Linhas inválidas: 2
//   • Taxa de sucesso: 98.67%
// ...
```

---

## 📋 Resultado da Validação

```json
{
  "success": true,
  "data": {
    "fileName": "CADASTROS.xlsx",
    "totalRows": 150,
    "validRows": 148,
    "invalidRows": 2,
    "successRate": 98.67,
    "structureValid": true,
    "summary": {
      "totalIssues": 2,
      "errors": 0,
      "warnings": 2,
      "infos": 0
    },
    "isQualityGood": true,
    "issues": [
      {
        "row": 45,
        "field": "CNPJ",
        "value": "11.111.111/0001-11",
        "issue": "Valor duplicado 2 vezes: \"11111111000111\"",
        "severity": "warning"
      },
      {
        "row": 120,
        "field": "email",
        "value": "invalid-email",
        "issue": "Formato inválido. Esperado: email",
        "severity": "warning"
      }
    ],
    "duplicateKeys": [
      {
        "field": "CNPJ",
        "value": "11111111000111",
        "count": 2
      }
    ],
    "validationTime": 234
  }
}
```

---

## 🔐 Segurança

✅ **Autenticação**: Firebase Auth obrigatória  
✅ **Autorização**: Usuário autenticado (todos têm acesso)  
✅ **Validação**: Input validation em todos endpoints  
✅ **Auditoria**: Integrada - log de todas as validações  
✅ **Multi-tenant**: Isolamento por tenantId  

---

## 📊 Casos de Uso

### Case 1: Validar Antes de Usar

```
Gerente ELERA:
  1. Recber novo arquivo DADOS CTE - ELERA.xlsx
  2. Chamar validateExternalData()
  3. Se taxa >= 95%: usar
  4. Se taxa < 95%: corrigir e revalidar
```

### Case 2: Relatório para Gerente

```
Sistema:
  1. Cada noite, validar CADASTROS.xlsx
  2. Se problemas: enviar relatório por email
  3. Gerente revisa e corrige offline
  4. Arquivo atualizado no dia seguinte
```

### Case 3: Check de Consistência

```
Admin:
  1. Antes de processar integrações
  2. Chamar checkDataConsistency()
  3. Se tudo OK: prosseguir
  4. Se problemas: avisar usuário
```

---

## 🧪 Testes

### Test 1: Validar ELERA CTE

```json
{
  "tenantId": "default",
  "dataType": "elera-cte"
}
```

Esperado:
- ✅ Arquivo encontrado e válido
- ✅ Taxa de sucesso > 90%
- ✅ Estrutura válida

### Test 2: Validar CADASTROS

```json
{
  "tenantId": "default",
  "dataType": "cadastros"
}
```

Esperado:
- ✅ Arquivo encontrado e válido
- ✅ CNPJs validados com check digit
- ✅ Sem duplicatas

### Test 3: Relatório Detalhado

```json
{
  "tenantId": "default",
  "dataType": "cadastros"
}
```

Esperado:
- ✅ Retorna `summary` em texto
- ✅ Texto legível em português
- ✅ Recomendação clara

### Test 4: Check de Consistência

```json
{
  "tenantId": "default",
  "checks": [
    { "dataType": "elera-cte" },
    { "dataType": "cadastros" }
  ]
}
```

Esperado:
- ✅ Valida ambos os arquivos
- ✅ Retorna média de sucesso
- ✅ Recomendação consolidada

---

## 🛑 Erros Esperados

### Erro: Arquivo Não Encontrado

```
Status: 400 Bad Request
Message: "Arquivo não encontrado: path/to/file.xlsx"
Solução: Verificar caminho do arquivo
```

### Erro: Coluna Obrigatória Faltando

```
Status: 200 (mas isQualityGood: false)
Message: "Colunas obrigatórias faltando: numero, data entrada"
Solução: Adicionar colunas no arquivo
```

### Erro: Duplicatas Encontradas

```
Status: 200 (mas warning)
severity: "warning"
Message: "Valor duplicado 5 vezes: '12345'"
Solução: Remover duplicatas
```

### Erro: Taxa de Sucesso Baixa

```
Recomendação: "❌ Dados não estão prontos. Corrigir erros antes de usar."
- Revisar cada erro no array de issues
- Corrigir no arquivo original
- Revalidar
```

---

## 💡 Boas Práticas

### ✅ Recomendado

```
1. Validar dados antes de usar (nunca assume que está OK)
2. Revisar arquivo original antes de corrigir erros
3. Usar relatório detalhado para entender problemas
4. Auditar mudanças em dados críticos
5. Rodar consistência antes de processar lotes
```

### ❌ Não Recomendado

```
1. Ignorar avisos (warnings)
2. Usar dados com taxa < 80%
3. Não revisar duplicatas
4. Processar sem validation
5. Confiar em dados sem auditoria
```

---

## 📈 Performance

| Operação | Tempo | Limite |
|----------|-------|--------|
| Validar 150 linhas | ~200ms | OK |
| Validar 1000 linhas | ~500ms | OK |
| Validar 10000 linhas | ~5s | Considerável |
| Relatório | +100ms | OK |
| Consistency check | 2x validação | OK |

---

## 🔄 Integração com Pipeline

### Fluxo Ideal

```
Usuario Upload Arquivo
     ↓
System: validateExternalData()
     ↓
Taxa >= 95% & sem erros?
  ├─ SIM → Usar dados
  └─ NÃO → Avisar usuário + Relatório

Usuario Corrige Offline
     ↓
Usuario Re-upload
     ↓
System: validateExternalData() novamente
     ↓
OK → Aplicar mapeamento
```

---

## 📊 Monitoramento

### Audit Log

Cada validação registra em auditoria:

```
Action: EXTERNAL_DATA_VALIDATION
User: uid_123
Tenant: default
Details:
  - dataType: "cadastros"
  - totalRows: 150
  - successRate: 98.67
  - totalIssues: 2
```

### Relatórios Possíveis

1. **Relatório Diário**: Validações realizadas
2. **Relatório de Qualidade**: Taxa de sucesso por arquivo
3. **Relatório de Erros**: Problemas recorrentes

---

## 🚀 Próximas Melhorias

- [ ] Interface web para visualizar relatórios
- [ ] Auto-correction de alguns erros
- [ ] Comparação entre versões do arquivo
- [ ] Agendamento automático de validações
- [ ] Webhooks para notificações
- [ ] Integração com Google Sheets
- [ ] Export de relatórios em PDF

---

## 📞 Suporte

**Dúvida**: Como validar um arquivo custom?  
→ Ver seção "Para Custom" com exemplo de rules

**Problema**: Taxa baixa, não sei o que corrigir?  
→ Chamar `getDataQualityReport()` para detalhes

**Erro**: Arquivo "não encontrado"?  
→ Verificar que filePath está correto ou usar padrão

---

**Versão**: 1.0  
**Data**: 13 de Fevereiro de 2026  
**Status**: ✅ **PRONTO PARA PRODUÇÃO**
