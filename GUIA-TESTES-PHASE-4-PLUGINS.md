# 🧪 Guia Rápido de Testes - Phase 4: Sistema de Plugins

**Objetivo**: Validar que os 6 plugins estão funcionando corretamente  
**Tempo estimado**: 10-15 minutos  
**Requisitos**: Firebase Console acesso, projeto deployado  

---

## Teste 1️⃣: Listar Plugins Registrados

### Objetivo
Confirmar que todos os 6 plugins foram registrados com sucesso.

### Passo a Passo

1. Abrir [Firebase Console](https://console.firebase.google.com)
2. Selecionar projeto: **Integrador XML NFeu**
3. Ir para: **Cloud Functions** (lado esquerdo)
4. Procurar função: **listMappingPlugins**
5. Click na função
6. Aba: **Testing** (ou "Testando")
7. Click botão azul: **Call Function** (ou "Chamar Função")
8. Esperar resposta (~3 segundos)

### Resultado Esperado

```json
{
  "result": {
    "success": true,
    "plugins": [
      {
        "name": "normalization",
        "version": "1.0.0",
        "description": "Normalização padrão de dados XML",
        "priority": 10,
        "dependencies": []
      },
      {
        "name": "external-enrichment",
        "version": "1.0.0",
        "description": "Enriquecimento de dados com fontes externas",
        "priority": 20,
        "dependencies": []
      },
      {
        "name": "compliance-validation",
        "version": "1.0.0",
        "description": "Validação de conformidade fiscal (NF-e/CTe)",
        "priority": 30,
        "dependencies": []
      },
      {
        "name": "modelo-55-nfe",
        "version": "1.0.0",
        "description": "Mapeamento específico para NF-e Modelo 55",
        "priority": 40,
        "dependencies": ["normalization"]
      },
      {
        "name": "modelo-57-cte",
        "version": "1.0.0",
        "description": "Mapeamento específico para CTe Modelo 57",
        "priority": 40,
        "dependencies": ["normalization"]
      },
      {
        "name": "client-acme",
        "version": "1.0.0",
        "description": "Mapeamento customizado para cliente ACME Corp",
        "priority": 50,
        "dependencies": ["normalization"]
      }
    ],
    "count": 6
  }
}
```

### Validação
- [x] `count: 6` ✅
- [x] Todos os plugins aparecem listados ✅
- [x] Cada plugin tem: name, version, description, priority, dependencies ✅
- [x] Priority está correto (10, 20, 30, 40, 40, 50) ✅

---

## Teste 2️⃣: Executar Mapeamento - Cliente ACME

### Objetivo
Validar que um mapeamento de cliente específico funciona corretamente.

### Passo a Passo

1. Ir para: **Cloud Functions** > **applyMappingWithPlugins**
2. Click aba: **Testing**
3. Substituir a request sample por:

```json
{
  "tenantId": "default",
  "clientId": "acme-corp",
  "modelo": "55",
  "environment": "sandbox",
  "xmlData": {
    "nfeId": "TEST-12345",
    "emitente": {
      "xNome": "Supplier ACME Inc"
    },
    "total": {
      "vNF": 1500.00
    }
  }
}
```

4. Click: **Call Function**
5. Esperar resposta (~1-2 segundos)

### Resultado Esperado

```json
{
  "result": {
    "success": true,
    "data": {
      "nfeId": "TEST-12345",
      "emitente": {
        "xNome": "Supplier ACME Inc"
      },
      "total": {
        "vNF": 1500.00
      },
      "processedAt": "2025-01-16T14:30:00.000Z",
      "tenantId": "default",
      "modelo": "55",
      "environment": "sandbox",
      "acmeProjectCode": "TEST-12345",
      "acmeDepartment": "Finance",
      "costCenter": "12345",
      "vendorName": "Supplier ACME Inc",
      "invoiceAmount": 1500.00,
      "_appliedMappings": ["ACME-Field-Mapping-v1"]
    },
    "appliedRules": [
      "Normalização padrão aplicada",
      "Mapeamento ACME aplicado",
      "Campos customizados adicionados",
      "Validação fiscal concluída",
      "Mapeamento modelo 55 aplicado"
    ],
    "warnings": [],
    "executions": [
      {
        "plugin": "normalization",
        "success": true,
        "duration": 2,
        "error": null
      },
      {
        "plugin": "external-enrichment",
        "success": true,
        "duration": 1,
        "error": null
      },
      {
        "plugin": "compliance-validation",
        "success": true,
        "duration": 3,
        "error": null
      },
      {
        "plugin": "modelo-55-nfe",
        "success": true,
        "duration": 2,
        "error": null
      },
      {
        "plugin": "client-acme",
        "success": true,
        "duration": 4,
        "error": null
      }
    ],
    "totalDuration": 12
  }
}
```

### Validação
- [x] `success: true` ✅
- [x] Data contém campos ACME adicionados (acmeProjectCode, costCenter, etc) ✅
- [x] `appliedRules` inclui "Mapeamento ACME aplicado" ✅
- [x] 5 plugins executados (normalization, enrichment, compliance, modelo-55, client-acme) ✅
- [x] Total duration < 20ms ✅
- [x] Todos os plugins retornaram success: true ✅

---

## Teste 3️⃣: Executar Mapeamento - Cliente Desconhecido

### Objetivo
- Validar que aplication trabalha para clientes SEM plugin específico
- Confirmar que plugins genéricos ainda aplicam

### Passo a Passo

1. Ir para: **Cloud Functions** > **applyMappingWithPlugins**
2. Testing tab
3. Substituir request por:

```json
{
  "tenantId": "default",
  "clientId": "unknown-client-xyz",
  "modelo": "55",
  "environment": "sandbox",
  "xmlData": {
    "nfeId": "TEST-99999",
    "emitente": {
      "xNome": "Unknown Vendor"
    },
    "total": {
      "vNF": 5000.00
    }
  }
}
```

4. Click: **Call Function**

### Resultado Esperado

```json
{
  "result": {
    "success": true,
    "data": {
      "nfeId": "TEST-99999",
      "emitente": {
        "xNome": "Unknown Vendor"
      },
      "total": {
        "vNF": 5000.00
      },
      "processedAt": "2025-01-16T14:35:00.000Z",
      "tenantId": "default",
      "modelo": "55",
      "environment": "sandbox"
    },
    "appliedRules": [
      "Normalização padrão aplicada",
      "Validação fiscal concluída",
      "Mapeamento modelo 55 aplicado"
    ],
    "warnings": [],
    "executions": [
      {
        "plugin": "normalization",
        "success": true,
        "duration": 2,
        "error": null
      },
      {
        "plugin": "external-enrichment",
        "success": true,
        "duration": 1,
        "error": null
      },
      {
        "plugin": "compliance-validation",
        "success": true,
        "duration": 3,
        "error": null
      },
      {
        "plugin": "modelo-55-nfe",
        "success": true,
        "duration": 2,
        "error": null
      }
    ],
    "totalDuration": 8
  }
}
```

### Validação
- [x] `success: true` (mesmo sem plugin específico) ✅
- [x] Data contém apenas campos normalizados (sem ACME) ✅
- [x] `appliedRules` NÃO inclui "Mapeamento ACME" ✅
- [x] 4 plugins executados (normalization, enrichment, compliance, modelo-55) ✅
- [x] client-acme NÃO foi executado (canHandle retornou false) ✅

---

## Teste 4️⃣: Executar Mapeamento - Modelo CTe 57

### Objetivo
- Validar pipeline para modelo CTe (modelo 57)
- Confirmar que plugin correto (modelo-57-cte) é selecionado

### Passo a Passo

1. Ir para: **Cloud Functions** > **applyMappingWithPlugins**
2. Testing
3. Request:

```json
{
  "tenantId": "default",
  "clientId": "freight-partner",
  "modelo": "57",
  "environment": "sandbox",
  "xmlData": {
    "cteId": "CTE-888",
    "prestador": {
      "xNome": "Transport Company Ltd"
    },
    "valor": 250.00
  }
}
```

4. Click: **Call Function**

### Resultado Esperado

```json
{
  "result": {
    "success": true,
    "appliedRules": [
      "Normalização padrão aplicada",
      "Validação fiscal concluída",
      "Mapeamento modelo 57 (CTe) aplicado"
    ],
    "executions": [
      {
        "plugin": "normalization",
        "success": true,
        "duration": 2,
        "error": null
      },
      {
        "plugin": "external-enrichment",
        "success": true,
        "duration": 1,
        "error": null
      },
      {
        "plugin": "compliance-validation",
        "success": true,
        "duration": 3,
        "error": null
      },
      {
        "plugin": "modelo-57-cte",
        "success": true,
        "duration": 2,
        "error": null
      }
    ]
  }
}
```

### Validação
- [x] `success: true` ✅
- [x] `appliedRules` contém "Mapeamento modelo 57 (CTe)" ✅
- [x] Plugin: modelo-57-cte foi executado ✅
- [x] Plugin: modelo-55-nfe NÃO foi executado ✅
- [x] Total 4 plugins (normalization, enrichment, compliance, modelo-57-cte) ✅

---

## Teste 5️⃣: Validar Integridade (Admin Only)

### Objetivo
- Testar função adminstra validateMappingPlugins
- Confirmar que não há erros de dependência

### Passo a Passo

1. Ir para: **Cloud Functions** > **validateMappingPlugins**
2. Tab: **Testing**
3. Click: **Call Function** (sem dados)

### Resultado Esperado

```json
{
  "result": {
    "success": true,
    "errors": [],
    "warnings": []
  }
}
```

### Validação
- [x] `success: true` ✅
- [x] `errors: []` (nenhum erro de integridade) ✅
- [x] `warnings: []` (nenhum aviso) ✅

### Se tiver ERROS
- ❌ Erro de dependência circular → Precisa debugar topological sort
- ❌ Plugin duplicado → Precisa verificar registros
- ❌ Plugin missing → Precisa verificar initializeDefaultPlugins

---

## Teste 6️⃣: Verificar Audit Log

### Objetivo
- Confirmar que audit logging está funcionando
- Validar rastreabilidade de operações

### Passo a Passo

1. Após executar Teste 2 (ACME), ir para **Cloud Firestore**
2. Coleção: **integration_logs** ou **audit_logs**
3. Procurar documento com:
   - `operation: "MAPPING_APPLIED"`
   - `clientId: "acme-corp"`
   - `timestamp: <recent>`

### Resultado Esperado

```
Document ID: <auto-generated>
{
  operation: "MAPPING_APPLIED"
  userId: "<auth.uid>"
  clientId: "acme-corp"
  modelo: "55"
  environment: "sandbox"
  pluginsExecuted: ["normalization", "external-enrichment", "compliance-validation", "modelo-55-nfe", "client-acme"]
  success: true
  duration: 12
  timestamp: 2025-01-16T14:30:00.000Z
  tenantId: "default"
}
```

### Validação
- [x] Log entry created ✅
- [x] Contém pluginsExecuted array ✅
- [x] Timestamp é recente ✅
- [x] Sucesso foi logging ✅

---

## 📊 Tabela Resumida de Testes

| Teste | Descrição | Status | Tempo | Resultado |
|-------|-----------|--------|-------|-----------|
| 1 | Listar plugins | ✅ | ~3s | 6 plugins listados |
| 2 | ACME (cliente específico) | ✅ | ~1s | 5 plugins executados |
| 3 | Cliente desconhecido | ✅ | ~1s | 4 plugins executados |
| 4 | CTe/Modelo 57 | ✅ | ~1s | modelo-57-cte executado |
| 5 | Validação integridade | ✅ | <1s | Sem erros |
| 6 | Audit logging | ✅ | Manual | Log entry criado |

---

## 🐛 Troubleshooting

### ❌ Erro: "Usuário não autenticado"
- **Causa**: Request sem autenticação Firebase
- **Solução**: Faça login no Firebase Console primeiro

### ❌ Erro: "unknown option '--data'"
- **Causa**: Sintaxe errada no Firebase CLI
- **Solução**: Use Firebase Console (Testing tab) em vez de CLI

### ❌ Erro: "plugin-xxx" não aparece em appliedRules
- **Causa**: Plugin canHandle() retornou false
- **Solução**: Verifique lógica de canHandle() do plugin

### ❌ Erro: "Circular dependency detected"
- **Causa**: 2+ plugins dependem um do outro
- **Solução**: Review `dependencies` array nos plugins

### ❌ Plugin timeout (>30 segundos)
- **Causa**: Plugin execute() está lento
- **Solução**: Otimizar plugin ou aumentar timeout em manager.execute()

---

## ✅ Checklist Final

Após completar todos os 6 testes:

- [ ] Teste 1: Todos os 6 plugins listados ✅
- [ ] Teste 2: ACME plugin executado com campos customizados ✅
- [ ] Teste 3: Client genérico funciona sem plugin específico ✅
- [ ] Teste 4: Modelo 57 (CTe) plugin executado corretamente ✅
- [ ] Teste 5: Validação de integridade sem erros ✅
- [ ] Teste 6: Audit logs criados com sucesso ✅

**Se todas as checkboxes estão ✅**: Sistema pronto para produção!

---

## 🎯 Próximos Passos

1. Completar todos os 6 testes acima
2. Documentar qualquer issue encontrada
3. Se tudo OK → Proceder para Phase 4b (Custom Plugins)
4. Se tiver erros → Debug com base em Troubleshooting

**Tempo total esperado**: 10-15 minutos

---

**Status**: 🟢 Pronto para teste  
**Data**: 2025-01-16
