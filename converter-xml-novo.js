const fs = require('fs');
const path = require('path');

// Importar o conversor - usa dist compilado
const { XMLToJsonConverter } = require('./functions/dist/services/xmlToJsonConverter');

const xmlFilename = '35260244737358000258550020000001001513182993-procNFe.xml';
const xmlPath = path.join(__dirname, xmlFilename);

if (!fs.existsSync(xmlPath)) {
  console.error(`❌ Arquivo não encontrado: ${xmlPath}`);
  process.exit(1);
}

const xmlContent = fs.readFileSync(xmlPath, 'utf8');
const converter = new XMLToJsonConverter();

(async () => {
  try {
    console.log('🔄 Convertendo XML...\n');
    console.log(`📄 Arquivo: ${xmlFilename}\n`);
    
    const jsonOutput = await converter.convertNFe55(xmlContent, {
      clientName: undefined,
      clientId: undefined
    });
    
    console.log('✅ XML CONVERTIDO COM SUCESSO!\n');
    console.log(JSON.stringify(jsonOutput, null, 2));
    
    // Salvar em arquivo
    const outputPath = path.join(__dirname, `${xmlFilename.replace('.xml', '')}-convertido.json`);
    fs.writeFileSync(outputPath, JSON.stringify(jsonOutput, null, 2));
    console.log(`\n💾 JSON salvo em: ${outputPath}`);
    
  } catch (err) {
    console.error('❌ Erro na conversão:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
})();
