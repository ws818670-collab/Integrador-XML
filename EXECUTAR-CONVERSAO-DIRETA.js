#!/usr/bin/env node
/**
 * Script para executar conversão XML→JSON e integração Avalara
 * SEM passar pelo Firebase Emulator
 */

const fs = require('fs');
const path = require('path');

// Carregar o conversor já compilado
const { XMLToJsonConverter } = require('./functions/dist/services/xmlToJsonConverter');

// Configuração
const XML_PATH = './Mapping/35250961838884000142550040000090011005490610-procNFe (2).xml';
const TEMPLATE_PATH = './Mapping/Json de mapeamento de campo.json';
const OUTPUT_JSON_PATH = './Mapping/JSON-CONVERTIDO.json';

async function main() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  CONVERSÃO XML → JSON (SEM EMULATOR)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // 1. Ler XML
    console.log('📖 1. Lendo XML...');
    const xmlContent = fs.readFileSync(XML_PATH, 'utf-8');
    console.log(`   ✅ XML lido: ${xmlContent.length} caracteres\n`);

    // 2. Ler template correto
    console.log('📋 2. Lendo template correto...');
    const template = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf-8'));
    console.log('   ✅ Template carregado\n');

    // 3. Converter
    console.log('🔄 3. Convertendo XML → JSON...');
    const converter = new XMLToJsonConverter();
    const jsonGerado = await converter.convertNFe55(xmlContent);
    console.log('   ✅ Conversão concluída\n');

    // 4. Verificar estrutura
    console.log('🔍 4. Verificando estrutura...\n');

    // Verificação 1: parceiro.endereco deve ser STRING
    const enderecoEhString = typeof jsonGerado.parceiro.endereco === 'string';
    console.log(`   📍 parceiro.endereco é string? ${enderecoEhString ? '✅ SIM' : '❌ NÃO'}`);
    if (enderecoEhString) {
      console.log(`      Valor: "${jsonGerado.parceiro.endereco}"`);
    } else {
      console.log(`      ❌ ERRO: É ${typeof jsonGerado.parceiro.endereco} = ${JSON.stringify(jsonGerado.parceiro.endereco)}`);
    }

    // Verificação 2: dataEmissao deve estar no ROOT, não em datas
    const temDataEmissaoRoot = jsonGerado.dataEmissao !== undefined;
    const temDatasObject = jsonGerado.datas !== undefined;
    console.log(`\n   📅 dataEmissao no root? ${temDataEmissaoRoot ? '✅ SIM' : '❌ NÃO'}`);
    console.log(`   🚫 Tem objeto 'datas' aninhado? ${temDatasObject ? '❌ SIM (ERRADO!)' : '✅ NÃO (CORRETO!)'}`);

    // Verificação 3: cfop deve ser STRING ou número, não objeto
    if (jsonGerado.itens && jsonGerado.itens.length > 0) {
      const cfopEhString = typeof jsonGerado.itens[0].cfop === 'string' || typeof jsonGerado.itens[0].cfop === 'number';
      console.log(`\n   🔢 itens[0].cfop é string/número? ${cfopEhString ? '✅ SIM' : '❌ NÃO'}`);
      if (cfopEhString) {
        console.log(`      Valor: ${jsonGerado.itens[0].cfop}`);
      } else {
        console.log(`      ❌ ERRO: É objeto = ${JSON.stringify(jsonGerado.itens[0].cfop)}`);
      }
    }

    // Resumo
    const tudoCorreto = enderecoEhString && temDataEmissaoRoot && !temDatasObject;
    console.log(`\n${tudoCorreto ? '✅ ESTRUTURA CORRETA!' : '❌ ESTRUTURA COM ERROS!'}\n`);

    // 5. Salvar JSON gerado
    console.log('💾 5. Salvando JSON...');
    fs.writeFileSync(OUTPUT_JSON_PATH, JSON.stringify(jsonGerado, null, 2));
    console.log(`   ✅ Salvo em: ${OUTPUT_JSON_PATH}\n`);

    // 6. Mostrar amostra
    console.log('📊 6. Amostra do JSON gerado:\n');
    console.log(JSON.stringify({
      codigoEmpresa: jsonGerado.codigoEmpresa,
      modelo: jsonGerado.modelo,
      parceiro: {
        codigo: jsonGerado.parceiro.codigo,
        endereco: jsonGerado.parceiro.endereco,
        numero: jsonGerado.parceiro.numero
      },
      dataEmissao: jsonGerado.dataEmissao,
      itens: jsonGerado.itens ? [{
        cfop: jsonGerado.itens[0]?.cfop,
        quantidade: jsonGerado.itens[0]?.quantidade
      }] : []
    }, null, 2));

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    if (tudoCorreto) {
      console.log('✅ JSON CONVERTIDO COM SUCESSO!\n');
      console.log('Próximo passo: Integrar com Avalara Tax Compliance\n');
      return jsonGerado;
    } else {
      console.log('❌ JSON COM PROBLEMAS NA ESTRUTURA!\n');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Executar
main().catch(console.error);
