# Regras de Mapeamento XML → JSON Avalara/Oracle

**Versão**: 1.0.0  
**Data**: 27/01/2026  
**Status**: ✅ Implementado

---

## Visão Geral

Este documento detalha as regras de mapeamento entre XML de NFe (modelo 55) e o formato JSON esperado pela API Avalara Tax Compliance / Oracle Fiscal.

## Princípios Fundamentais

### 1. Respeito aos Blocos XML

O XML da NFe possui diversos blocos (grupos) que organizam as informações. **Tags com o mesmo nome podem aparecer em diferentes blocos**, por isso é fundamental respeitar o contexto:

- **`<emit>`**: Dados do **emitente** (empresa que emite a nota)
- **`<dest>`**: Dados do **destinatário/tomador** (parceiro comercial)
- **`<total>`**: Valores **totais** da nota fiscal
- **`<det>`**: **Itens** individuais da nota (produtos/serviços)

**Exemplo**: A tag `<CNPJ>` aparece tanto em `<emit>` quanto em `<dest>`:
```xml
<emit>
  <CNPJ>12345678000190</CNPJ> <!-- CNPJ do emitente -->
</emit>
<dest>
  <CNPJ>98765432000100</CNPJ> <!-- CNPJ do destinatário -->
</dest>
```

### 2. Totais vs Itens

- **Totais** (`vBC`, `vICMS`, `vPIS`, etc.) vêm do bloco `<total><ICMSTot>`
- **Valores por item** vêm dos blocos `<det>` individuais
- Quando há múltiplos `vBC` no XML, o do total é o que está em `<ICMSTot>`

---

## Mapeamentos Principais

### Cabeçalho do Documento

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `codigoEmpresa` | `emit/CNPJ` | CNPJ do emitente |
| `codigoContribuinte` | `emit/CNPJ` | Mesmo que codigoEmpresa (futuro: pode ser dinâmico) |
| `modelo` | `ide/mod` | Ex: "55" (NFe), "57" (CTe) |
| `numeroDocumento` | `ide/nNF` | Número da nota fiscal |
| `tipoPagamento` | `ide/indPag` | Indicador de pagamento |
| `serie` | `ide/serie` | Série da nota |
| `subserie` | - | Vazio (não existe no XML padrão) |
| `situacao` | - | Fixo: `0` (padrão) |
| `chaveNFe` | `protNFe/infProt/chNFe` ou `infNFe/@Id` | Chave de acesso de 44 dígitos |
| `finalidadeNotaFiscal` | `ide/finNFe` | 1=Normal, 2=Complementar, etc |

### Datas

| Campo JSON | Origem XML | Transformação |
|------------|-----------|---------------|
| `dataEmissao` | `ide/dhEmi` ou `ide/dEmi` | ISO 8601 (mantém formato original) |
| `dataEntradaSaida` | `ide/dhSaiEnt` ou `ide/dSaiEnt` | Se vazio, usa `dataEmissao` |
| **`periodoEscrituracao`** | **Calculado de `dhEmi`** | **AAAA-MM** (ex: "2024-01") |

#### Regra Especial: periodoEscrituracao

```typescript
// Entrada: dhEmi = "2024-01-15T10:30:00-03:00"
// Saída: periodoEscrituracao = "2024-01"

const dateStr = dhEmi.split('T')[0]; // "2024-01-15"
const [year, month] = dateStr.split('-'); // ["2024", "01"]
return `${year}-${month}`; // "2024-01"
```

### Parceiro (Destinatário)

**Importante**: Todos os dados do parceiro vêm do bloco **`<dest>`** (destinatário/tomador).

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `parceiro.codigo` | `dest/CNPJ` ou `dest/CPF` | Identificação fiscal |
| `parceiro.nome` | `dest/xNome` | Nome/Razão social |
| `parceiro.cnpj` | `dest/CNPJ` ou `dest/CPF` | Mesmo que `codigo` |
| `parceiro.inscricaoEstadual` | `dest/IE` | IE do destinatário |
| `parceiro.endereco.logradouro` | `dest/enderDest/xLgr` | Do bloco `enderDest` |
| `parceiro.endereco.numero` | `dest/enderDest/nro` | Do bloco `enderDest` |
| `parceiro.endereco.complemento` | `dest/enderDest/xCpl` | Do bloco `enderDest` |
| `parceiro.endereco.bairro` | `dest/enderDest/xBairro` | Do bloco `enderDest` |
| `parceiro.endereco.cep` | `dest/enderDest/CEP` | Do bloco `enderDest` |
| `parceiro.endereco.paisCodigoIBGE` | `dest/enderDest/cPais` | Padrão: "1058" (Brasil) |
| `parceiro.endereco.municipioCodigoIBGE` | `dest/enderDest/cMun` | Do bloco `enderDest` |
| `parceiro.tipoParceiro` | - | Fixo: `1` (Cliente) |
| `parceiro.email` | - | Vazio (não obrigatório) |

### Totais da Nota

**Importante**: Todos os valores vêm do bloco **`<total><ICMSTot>`** (totais gerais).

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `totais.valorMercadorias` | `total/ICMSTot/vProd` | Valor total dos produtos |
| `totais.valorServicos` | - | Fixo: `0` (NFe não tem serviços) |
| `totais.valorDocumento` | `total/ICMSTot/vNF` | Valor total da nota |
| `totais.icms.valorBaseICMS` | `total/ICMSTot/vBC` | Base de cálculo ICMS total |
| `totais.icms.valorICMS` | `total/ICMSTot/vICMS` | ICMS total |
| `totais.icmsst.valorBaseICMSST` | `total/ICMSTot/vBCST` | Base ICMS-ST total |
| `totais.icmsst.valorICMSST` | `total/ICMSTot/vST` | ICMS-ST total |
| `totais.ipi.valorIPI` | `total/ICMSTot/vIPI` | IPI total |
| `totais.ipi.valorIPIDevolvido` | `total/ICMSTot/vIPIDevol` | IPI devolvido total |
| `totais.pis.valorPIS` | `total/ICMSTot/vPIS` | PIS total |
| `totais.cofins.valorCOFINS` | `total/ICMSTot/vCOFINS` | COFINS total |

### Itens da Nota

Cada bloco **`<det nItem="1">`** gera um objeto no array `itens[]`.

#### Produto

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `produto.codigo` | `det/prod/cProd` | Código do produto |
| `produto.descricao` | `det/prod/xProd` | Descrição |
| `produto.ncm` | `det/prod/NCM` | NCM (8 dígitos) |
| `produto.cest` | - | Fixo: "0000000" (opcional) |
| `produto.tipoItem` | - | Fixo: `99` (Outros) |
| `produto.unidadeMedida` | `det/prod/uTrib` | UN, KG, etc |

#### CFOP

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `cfop.informado` | `det/prod/CFOP` | CFOP do item |
| `cfop.emitente` | `det/prod/CFOP` | Mesmo valor |

#### Valores

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `valores.valorUnidade` | `det/prod/vUnTrib` | Valor unitário |
| `valores.valorTotal` | `det/prod/vProd` | Valor total do item |
| `valores.valorContabil` | `det/prod/vProd` | Mesmo que `valorTotal` |

#### Impostos do Item

##### PIS

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `impostos.pis.situacaoTributaria` | `det/imposto/PIS/*/CST` | CST do PIS |
| `impostos.pis.aliquota` | `det/imposto/PIS/*/vAliqProd` ou `pPIS` | Alíquota (%) |
| `impostos.pis.baseCalculo` | `det/imposto/PIS/*/qBCProd` ou `vBC` | Base de cálculo |
| `impostos.pis.valor` | `det/imposto/PIS/*/vPIS` | Valor PIS |

**Nota**: PIS pode estar em `<PISAliq>`, `<PISQtde>`, `<PISNT>`, etc. O código busca dinamicamente.

##### COFINS

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `impostos.cofins.aliquota` | `det/imposto/COFINS/*/vAliqProd` ou `pCOFINS` | Alíquota (%) |
| `impostos.cofins.baseCalculo` | `det/imposto/COFINS/*/qBCProd` ou `vBC` | Base de cálculo |
| `impostos.cofins.valor` | `det/imposto/COFINS/*/vCOFINS` | Valor COFINS |

##### ICMS

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `impostos.icms.situacaoTributariaTabA` | `det/imposto/ICMS/*/orig` | Origem (0-8) |
| `impostos.icms.situacaoTributariaTabB` | `det/imposto/ICMS/*/CST` ou `CSOSN` | CST/CSOSN |
| `impostos.icms.aliquota` | `det/imposto/ICMS/*/pICMS` | Alíquota (%) |
| `impostos.icms.valor` | `det/imposto/ICMS/*/vICMS` | Valor ICMS |
| `impostos.icms.valorBase` | `det/imposto/ICMS/*/vBC` | Base de cálculo |
| `impostos.icms.valorBaseTributado` | `det/imposto/ICMS/*/vBC` | Mesmo que `valorBase` |

**Nota**: ICMS pode estar em `<ICMS00>`, `<ICMS10>`, `<ICMS20>`, ..., `<ICMS90>`, `<ICMSSN101>`, etc.

##### ICMS-ST

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `impostos.icmsst.valor` | `det/imposto/ICMS/*/vICMSST` ou `vST` | Valor ICMS-ST |
| `impostos.icmsst.valorBase` | `det/imposto/ICMS/*/vBCST` | Base ICMS-ST |

##### IPI

| Campo JSON | Origem XML | Observações |
|------------|-----------|-------------|
| `impostos.ipi.situacaoTributaria` | `det/imposto/IPI/*/CST` | CST do IPI |
| `impostos.ipi.valor` | - | Fixo: `0` (preenchido manualmente se houver) |

---

## Casos Especiais

### 1. Tags com Mesmo Nome em Blocos Diferentes

**Problema**: `<CNPJ>` existe em `<emit>` e `<dest>`.

**Solução**: Sempre usar o caminho completo no XPath:
```typescript
// ✅ Correto
cnpjEmpresa = extractValue(emit, 'CNPJ')     // emit/CNPJ
cnpjParceiro = extractValue(dest, 'CNPJ')    // dest/CNPJ

// ❌ Errado
cnpj = extractValue(xml, 'CNPJ')  // Qual CNPJ?
```

### 2. Impostos com Estrutura Variável

**Problema**: `<ICMS>` pode conter `<ICMS00>`, `<ICMS10>`, ..., `<ICMS90>`, `<ICMSSN101>`, etc.

**Solução**: Busca dinâmica da chave:
```typescript
const icmsGroup = imposto.ICMS || {};
const icmsKey = Object.keys(icmsGroup).find(k => k.startsWith('ICMS')) || '';
const icms = icmsKey ? icmsGroup[icmsKey] : {};
```

### 3. CPF vs CNPJ no Parceiro

**Problema**: Destinatário pode ser pessoa física (CPF) ou jurídica (CNPJ).

**Solução**: Tentar ambos com fallback:
```typescript
const cnpjParceiro = extractValue(dest, 'CNPJ') || extractValue(dest, 'CPF');
```

### 4. Valores Ausentes

**Problema**: Campos opcionais podem não existir no XML.

**Solução**: Sempre fornecer valores padrão:
```typescript
valorPIS: this.extractValue(total, 'vPIS') || '0'
```

---

## Campos Futuros (Planejamento)

### 1. Código Empresa/Contribuinte Dinâmico

**Atual**: Usa sempre o CNPJ do emitente.

**Futuro**: Permitir que o cliente configure códigos customizados:
```json
{
  "configuracoes": {
    "codigoEmpresaCustom": "EMP001",
    "codigoContribuinteCustom": "CONT001"
  }
}
```

**Implementação sugerida**:
- Adicionar collection `empresas_config` no Firestore
- Lookup por CNPJ antes de gerar JSON
- Se houver config, usar; senão, usar CNPJ

### 2. Subserie

**Atual**: Sempre vazio.

**Futuro**: Permitir configuração por cliente/empresa.

---

## Estrutura de Arquivos

### Mapeamentos
- [`shared/mappings/index.ts`](./shared/mappings/index.ts) - Mapeamento compartilhado
- [`functions/src/mappings.ts`](./functions/src/mappings.ts) - Mapeamento functions (sync)

### Conversão
- [`functions/src/services/xmlToJsonConverter.ts`](./functions/src/services/xmlToJsonConverter.ts) - Lógica de conversão

### Tipos
- [`shared/types/index.ts`](./shared/types/index.ts) - Tipos TypeScript

---

## Testes Recomendados

### 1. Teste com NFe Real
1. Pegar XML de NFe validado pela SEFAZ
2. Processar com `XMLToJsonConverter.convertNFe55()`
3. Verificar:
   - `codigoEmpresa` = CNPJ do emitente
   - `parceiro.cnpj` = CNPJ do destinatário
   - `periodoEscrituracao` = AAAA-MM da emissão
   - Totais correspondem aos do XML
   - Itens mapeados corretamente

### 2. Teste com NFe de Pessoa Física
1. Usar XML com `<dest><CPF>` ao invés de CNPJ
2. Verificar `parceiro.cnpj` = CPF informado

### 3. Teste com Múltiplos Itens
1. NFe com 10+ itens
2. Verificar array `itens[]` tem todos os elementos
3. Impostos mapeados por item

### 4. Teste com ICMS Variável
1. NFe com itens usando ICMS00, ICMS10, ICMS60, ICMSSN101
2. Verificar cada item pegou o CST/CSOSN correto

---

## Changelog

### v1.0.0 (27/01/2026)
- ✅ Implementação inicial completa
- ✅ Mapeamento NFe modelo 55
- ✅ Respeito aos blocos XML (emit, dest, total, det)
- ✅ Geração de `periodoEscrituracao` (AAAA-MM)
- ✅ Extração dinâmica de impostos variáveis
- ✅ Suporte a CPF/CNPJ no parceiro
- ✅ Documentação completa

---

## Contato e Suporte

Para dúvidas ou sugestões de melhorias neste mapeamento, consulte:
- [TECHNICAL.md](./TECHNICAL.md) - Arquitetura técnica
- [DATA-STRUCTURE.md](./DATA-STRUCTURE.md) - Estrutura de dados
- [SUMMARY.md](./SUMMARY.md) - Visão geral do projeto

---

**Última atualização**: 27/01/2026
