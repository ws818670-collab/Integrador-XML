const fs = require('fs');
const path = require('path');

// Importar o conversor - CORRIGIDO para usar dist
const { XMLToJsonConverter } = require('./functions/dist/services/xmlToJsonConverter');

const xmlPath = 'c:\\Users\\William.Santos\\Downloads\\35260244737358000258550020000001001513182993-procNFe.xml';
const xmlContent = fs.readFileSync(xmlPath, 'utf8');

const converter = new XMLToJsonConverter();

(async () => {
  try {
    console.log('🔄 Convertendo XML utilizando XMLToJsonConverter do projeto...\n');
    
    const jsonOutput = await converter.convertNFe55(xmlContent, {
      clientName: undefined,
      clientId: undefined
    });
    
    console.log('✅ XML CONVERTIDO COM SUCESSO!\n');
    console.log(JSON.stringify(jsonOutput, null, 2));
    
    // Salvar em arquivo
    const outputPath = 'c:\\Users\\William.Santos\\Downloads\\35260244737358000258550020000001001513182993-convertido.json';
    fs.writeFileSync(outputPath, JSON.stringify(jsonOutput, null, 2));
    console.log(`\n💾 JSON salvo em: ${outputPath}`);
    
  } catch (err) {
    console.error('❌ Erro na conversão:', err.message);
    process.exit(1);
  }
})();
