# Teste Rápido: Validação de Mapeamento XML → JSON

Este guia permite testar rapidamente se o novo mapeamento está funcionando corretamente.

## 🎯 Objetivo

Validar que:
1. ✅ `periodoEscrituracao` é gerado como AAAA-MM
2. ✅ Parceiro usa dados do bloco `<dest>`
3. ✅ Totais vêm do bloco `<total><ICMSTot>`
4. ✅ Itens são mapeados corretamente com impostos

---

## 📝 Pré-requisitos

```bash
# Certifique-se de estar no diretório do projeto
cd "c:\Meus-Projetos\Integrador XML NFE"

# Instalar dependências (se ainda não fez)
npm install
cd functions && npm install && cd ..
cd hosting && npm install && cd ..
```

---

## 🧪 Teste 1: Validação Simples (Node.js)

Crie um arquivo de teste temporário:

**`test-mapping.js`** (na raiz do projeto):

```javascript
const { XMLToJsonConverter } = require('./functions/src/services/xmlToJsonConverter.ts');
const fs = require('fs');

// XML de exemplo simples
const xmlSample = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc versao="4.00">
  <NFe>
    <infNFe Id="NFe35240112345678000190550010000001001234567890" versao="4.00">
      <ide>
        <mod>55</mod>
        <serie>1</serie>
        <nNF>100</nNF>
        <dhEmi>2024-01-15T10:30:00-03:00</dhEmi>
        <dhSaiEnt>2024-01-15T14:00:00-03:00</dhSaiEnt>
        <finNFe>1</finNFe>
        <indPag>0</indPag>
      </ide>
      <emit>
        <CNPJ>12345678000190</CNPJ>
        <xNome>EMPRESA TESTE LTDA</xNome>
        <IE>123456789</IE>
      </emit>
      <dest>
        <CNPJ>98765432000100</CNPJ>
        <xNome>CLIENTE EXEMPLO SA</xNome>
        <IE>987654321</IE>
        <enderDest>
          <xLgr>Rua das Flores</xLgr>
          <nro>123</nro>
          <xCpl>Sala 45</xCpl>
          <xBairro>Centro</xBairro>
          <cMun>3550308</cMun>
          <CEP>01000000</CEP>
          <cPais>1058</cPais>
        </enderDest>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>PROD001</cProd>
          <xProd>Produto de Teste</xProd>
          <NCM>12345678</NCM>
          <CFOP>5102</CFOP>
          <uTrib>UN</uTrib>
          <qTrib>10.00</qTrib>
          <vUnTrib>50.00</vUnTrib>
          <vProd>500.00</vProd>
        </prod>
        <imposto>
          <ICMS>
            <ICMS00>
              <orig>0</orig>
              <CST>00</CST>
              <vBC>500.00</vBC>
              <pICMS>18.00</pICMS>
              <vICMS>90.00</vICMS>
            </ICMS00>
          </ICMS>
          <PIS>
            <PISAliq>
              <CST>01</CST>
              <vBC>500.00</vBC>
              <pPIS>1.65</pPIS>
              <vPIS>8.25</vPIS>
            </PISAliq>
          </PIS>
          <COFINS>
            <COFINSAliq>
              <CST>01</CST>
              <vBC>500.00</vBC>
              <pCOFINS>7.60</pCOFINS>
              <vCOFINS>38.00</vCOFINS>
            </COFINSAliq>
          </COFINS>
        </imposto>
      </det>
      <total>
        <ICMSTot>
          <vBC>500.00</vBC>
          <vICMS>90.00</vICMS>
          <vBCST>0.00</vBCST>
          <vST>0.00</vST>
          <vProd>500.00</vProd>
          <vIPI>0.00</vIPI>
          <vIPIDevol>0.00</vIPIDevol>
          <vPIS>8.25</vPIS>
          <vCOFINS>38.00</vCOFINS>
          <vNF>500.00</vNF>
        </ICMSTot>
      </total>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt>
      <chNFe>35240112345678000190550010000001001234567890</chNFe>
    </infProt>
  </protNFe>
</nfeProc>`;

async function testMapeamento() {
  console.log('🧪 Iniciando teste de mapeamento...\n');
  
  const converter = new XMLToJsonConverter();
  
  try {
    const resultado = await converter.convertNFe55(xmlSample);
    
    console.log('✅ Conversão concluída!\n');
    console.log('📊 Resultados:\n');
    console.log(JSON.stringify(resultado, null, 2));
    
    // Validações
    console.log('\n🔍 Validações:\n');
    
    // 1. Período de escrituração
    const periodoEsperado = '2024-01';
    const periodoObtido = resultado.datas.periodoEscrituracao;
    console.log(`✓ Período Escrituração: ${periodoObtido} ${periodoObtido === periodoEsperado ? '✅' : '❌'}`);
    
    // 2. Parceiro = Destinatário
    const cnpjParceiro = resultado.parceiro.cnpj;
    console.log(`✓ CNPJ Parceiro (dest): ${cnpjParceiro} ${cnpjParceiro === '98765432000100' ? '✅' : '❌'}`);
    
    // 3. Código Empresa = Emitente
    const cnpjEmpresa = resultado.codigoEmpresa;
    console.log(`✓ CNPJ Empresa (emit): ${cnpjEmpresa} ${cnpjEmpresa === '12345678000190' ? '✅' : '❌'}`);
    
    // 4. Totais
    const vNF = resultado.totais.valorDocumento;
    console.log(`✓ Valor Total NFe: ${vNF} ${vNF === '500.00' ? '✅' : '❌'}`);
    
    // 5. Itens
    const qtdItens = resultado.itens.length;
    console.log(`✓ Quantidade Itens: ${qtdItens} ${qtdItens === 1 ? '✅' : '❌'}`);
    
    // 6. Impostos do item
    const icmsItem = resultado.itens[0].impostos.icms.valor;
    console.log(`✓ ICMS Item: ${icmsItem} ${icmsItem === '90.00' ? '✅' : '❌'}`);
    
    console.log('\n🎉 Teste concluído!');
    
  } catch (error) {
    console.error('❌ Erro no teste:', error);
  }
}

testMapeamento();
```

### Executar o teste:

```bash
# Com Node.js (se tiver ts-node instalado)
npx ts-node test-mapping.js

# OU compilar e executar
npx tsc test-mapping.js && node test-mapping.js
```

---

## 🧪 Teste 2: Via Emulator (Recomendado)

### 1. Subir o emulator

```bash
npm run firebase:emulate
```

### 2. Acessar a UI

Abra o navegador em: http://localhost:3000

### 3. Fazer upload de XML

1. Clique em "Selecionar XML"
2. Escolha um arquivo XML de NFe real
3. Clique em "Executar Integração"
4. Veja os logs no painel inferior

### 4. Verificar resultados

Nos logs, procure por:
```
✅ Documento convertido com sucesso
📦 JSON gerado:
{
  "codigoEmpresa": "12345678000190",
  "parceiro": {
    "cnpj": "98765432000100",
    ...
  },
  "datas": {
    "periodoEscrituracao": "2024-01"
  },
  ...
}
```

---

## 🔍 Checklist de Validação

Após executar o teste, verifique:

- [ ] `codigoEmpresa` = CNPJ do **emitente** (bloco `<emit>`)
- [ ] `codigoContribuinte` = CNPJ do **emitente** (bloco `<emit>`)
- [ ] `parceiro.cnpj` = CNPJ do **destinatário** (bloco `<dest>`)
- [ ] `parceiro.nome` = Nome do **destinatário** (bloco `<dest>`)
- [ ] `parceiro.endereco.logradouro` = Endereço do **destinatário** (bloco `<dest><enderDest>`)
- [ ] `datas.periodoEscrituracao` = **AAAA-MM** da data de emissão
- [ ] `totais.valorDocumento` = `vNF` do bloco `<total><ICMSTot>`
- [ ] `totais.icms.valorICMS` = `vICMS` do bloco `<total><ICMSTot>`
- [ ] `itens[0].produto.codigo` = `cProd` do bloco `<det><prod>`
- [ ] `itens[0].impostos.icms.valor` = `vICMS` do bloco `<det><imposto><ICMS>`
- [ ] `itens[0].impostos.pis.valor` = `vPIS` do bloco `<det><imposto><PIS>`

---

## 📄 Teste com XML Real

Se você tiver um XML de NFe real (baixado da SEFAZ), substitua o conteúdo da variável `xmlSample` no teste acima.

**Exemplo de fontes**:
- Portal da NFe: https://www.nfe.fazenda.gov.br/
- Ambiente de homologação Avalara
- Emissores de NFe (ex: TOTVS, SAP, etc)

---

## 🐛 Troubleshooting

### Erro: "Estrutura NFe inválida"
- ✅ Verifique se o XML tem a tag `<nfeProc>` ou `<NFe>` raiz
- ✅ Valide o XML com `xmllint` ou ferramenta online

### Erro: "Cannot read property 'X' of undefined"
- ✅ Verifique se o bloco esperado existe no XML
- ✅ Use `extractValue()` que retorna string vazia se não encontrar

### periodoEscrituracao vazio
- ✅ Verifique se `<dhEmi>` ou `<dEmi>` existe no bloco `<ide>`
- ✅ Formato esperado: `2024-01-15T10:30:00-03:00` ou `2024-01-15`

### Parceiro com dados do emitente
- ✅ Verifique se está usando `dest` e não `emit` para o parceiro
- ✅ Revise a função `buildAvalaraDocumentFromNFe()`

---

## 📚 Documentação Relacionada

- [MAPEAMENTO-REGRAS.md](./MAPEAMENTO-REGRAS.md) - Regras completas de mapeamento
- [DATA-STRUCTURE.md](./DATA-STRUCTURE.md) - Estrutura de dados
- [TECHNICAL.md](./TECHNICAL.md) - Arquitetura técnica

---

**Última atualização**: 27/01/2026
