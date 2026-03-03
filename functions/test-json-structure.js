// Teste simples para verificar a estrutura do JSON gerado
const { XMLToJsonConverter } = require('./dist/services/xmlToJsonConverter');
const fs = require('fs');

async function test() {
  const converter = new XMLToJsonConverter();
  
  // Leia seu arquivo XML
  const xmlPath = process.argv[2];
  if (!xmlPath) {
    console.log('❌ Uso: node test-json-structure.js <caminho-do-xml>');
    process.exit(1);
  }
  
  const xmlContent = fs.readFileSync(xmlPath, 'utf-8');
  
  console.log('🔄 Convertendo XML para JSON...\n');
  const jsonDoc = await converter.convertNFe55(xmlContent);
  
  console.log('📄 JSON GERADO:\n');
  console.log(JSON.stringify(jsonDoc, null, 2));
  
  console.log('\n\n✅ VERIFICAÇÕES:');
  console.log(`- parceiro.endereco é string? ${typeof jsonDoc.parceiro.endereco === 'string' ? '✅ SIM' : '❌ NÃO (objeto)'}`);
  console.log(`- dataEmissao na raiz? ${jsonDoc.dataEmissao ? '✅ SIM' : '❌ NÃO'}`);
  console.log(`- objeto "datas" existe? ${jsonDoc.datas ? '❌ SIM (erro!)' : '✅ NÃO'}`);
  console.log(`- subserie existe? ${jsonDoc.subserie !== undefined ? '✅ SIM' : '❌ NÃO'}`);
}

test().catch(console.error);
