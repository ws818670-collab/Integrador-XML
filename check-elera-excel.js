/**
 * Script para verificar o que está sendo lido da planilha ELERA
 */
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

console.log('📋 Verificando planilha DADOS CTE - ELERA.xlsx\n');

const xlsxPath = path.join(__dirname, 'functions', 'DADOS CTE - ELERA.xlsx');

if (!fs.existsSync(xlsxPath)) {
  console.error('❌ Arquivo não encontrado em:', xlsxPath);
  process.exit(1);
}

console.log('✅ Arquivo encontrado em:', xlsxPath);

const workbook = XLSX.readFile(xlsxPath);
console.log('\n📚 Abas disponíveis:', workbook.SheetNames);

// ====== ABA 1 ======
console.log('\n=== ABA 1 ===');
const sheet1Name = workbook.SheetNames[0];
console.log('Nome da aba:', sheet1Name);

const sheet1 = workbook.Sheets[sheet1Name];
const data1 = XLSX.utils.sheet_to_json(sheet1, { header: 1 });

console.log('Cabeçalho (primeira linha):', data1[0]);
console.log('Primeiras 3 linhas de dados:');
for (let i = 1; i < Math.min(4, data1.length); i++) {
  console.log(`  Linha ${i}:`, data1[i]);
}

// ====== ABA 2 ======
console.log('\n=== ABA 2 ===');
const sheet2Name = workbook.SheetNames[1] || 'NÃO EXISTE';
console.log('Nome da aba:', sheet2Name);

if (workbook.SheetNames[1]) {
  const sheet2 = workbook.Sheets[sheet2Name];
  const data2 = XLSX.utils.sheet_to_json(sheet2, { header: 1 });

  console.log('Cabeçalho (primeira linha):', data2[0]);
  console.log('Primeiras 5 linhas de dados:');
  for (let i = 1; i < Math.min(6, data2.length); i++) {
    console.log(`  Linha ${i}:`, data2[i]);
  }
}
