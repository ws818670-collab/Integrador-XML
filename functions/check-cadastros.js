const XLSX = require('xlsx');
const path = require('path');

console.log('📂 Verificando CADASTROS.xlsx...\n');

// Verificar arquivo em functions/
const cadastroPath = path.join(__dirname, 'CADASTROS.xlsx');
console.log('Caminho:', cadastroPath);

const wb = XLSX.readFile(cadastroPath);
console.log('Abas:', wb.SheetNames);

const sheet = wb.Sheets[wb.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(sheet, {header: 1});

console.log('\n📋 Primeiras 6 linhas:');
data.slice(0, 6).forEach((row, i) => {
  console.log(`Linha ${i}:`, row);
});

console.log('\n📊 Total de linhas:', data.length);

// Verificar header
const header = data[0];
console.log('\n📌 Header (linha 0):', header);
console.log('   - Coluna A:', header[0]);
console.log('   - Coluna B:', header[1]);
console.log('   - Coluna C:', header[2]);
