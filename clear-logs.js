#!/usr/bin/env node

/**
 * Script para Limpar Logs (Desenvolvimento)
 * 
 * Uso: node clear-logs.js
 * 
 * Deleta todos os logs antigos do Firestore para que novos logs
 * sejam criados com userId correto.
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

// Inicializar Firebase
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-fiscal.firebaseio.com'
});

const db = admin.firestore();

async function clearLogs() {
  console.log('🧹 Iniciando limpeza de logs...\n');

  try {
    // Buscar todos os logs
    const snapshot = await db.collection('integration_logs').get();
    console.log(`📊 Total de logs encontrados: ${snapshot.size}`);

    if (snapshot.empty) {
      console.log('✅ Nenhum log para deletar!\n');
      process.exit(0);
    }

    // Deletar em batch
    const batch = db.batch();
    let count = 0;

    snapshot.docs.forEach((doc) => {
      console.log(`  ❌ Deletando: ${doc.id} (${doc.data().fileName})`);
      batch.delete(doc.ref);
      count++;
    });

    // Executar batch
    await batch.commit();

    console.log(`\n✅ Limpeza concluída! ${count} logs deletados.\n`);
    console.log('📝 Próximo passo:');
    console.log('   1. Fazer login no sistema');
    console.log('   2. Criar um novo usuário (ou fazer teste)');
    console.log('   3. Os logs agora aparecerão apenas para o usuário logado\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao limpar logs:', error);
    process.exit(1);
  }
}

// Executar
clearLogs();
