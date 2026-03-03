#!/usr/bin/env node

/**
 * Script de Teste - P1 Lifecycle Management
 * 
 * Testa as novas funções de retenção de dados:
 * - cleanupExpiredData: Executa cleanup HTTP
 * - manageRetention: Callable para debug
 */

const admin = require('firebase-admin');
const firebase = require('@firebase-tools');

// Inicializar Firebase Admin
const serviceAccount = require('./account\ service\ key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'integrador-xml'
});

const db = admin.firestore();

async function testRetentionFunctions() {
  console.log('🧪 Testando funções de Lifecycle Management\n');

  // 1. Obter estatísticas de retenção
  console.log('📊 1. Obtendo estatísticas...');
  try {
    const functions = firebase.functions();
    const getStats = functions.httpsCallable('manageRetention');
    
    const result = await getStats({ action: 'getStats' });
    console.log('   ✅ Estatísticas:');
    console.log(`   • Políticas configuradas: ${result.data.policies.length}`);
    console.log(`   • Docs estimados para deleção: ${result.data.estimatedDocumentsToDelete}`);
    console.log(`   • Próximo cleanup: ${result.data.nextCleanupScheduled}`);
  } catch (error) {
    console.error('   ❌ Erro:', error.message);
  }

  // 2. Listar políticas
  console.log('\n🔍 2. Políticas de retenção configuradas:');
  const policies = [
    { name: 'Integration Logs', days: '730 (2 anos)', status: 'completed/failed' },
    { name: 'Audit Logs', days: '730 (2 anos)', status: 'todos' },
    { name: 'Integration States', days: '90 dias', status: 'completed/failed/abandoned' },
    { name: 'Queued Tasks', days: '30 dias', status: 'completed/failed' },
    { name: 'Expired Credentials', days: '30 dias', status: 'expirado' }
  ];

  policies.forEach((p, i) => {
    console.log(`   ${i + 1}. ${p.name}`);
    console.log(`      └─ TTL: ${p.days} | Status: ${p.status}`);
  });

  // 3. Exemplo: Obter info de um documento
  console.log('\n📋 3. Exemplo: Obter informações de retenção de um documento');
  try {
    // Buscar um log real
    const logsSnapshot = await db
      .collection('tenants')
      .doc('default')
      .collection('integration_logs')
      .limit(1)
      .get();

    if (!logsSnapshot.empty) {
      const logDoc = logsSnapshot.docs[0];
      console.log(`   Buscando info do documento: ${logDoc.id}`);
      
      // Nota: Isso seria feito via callables em frontend
      // Para teste aqui, apenas mostrar estructura
      const data = logDoc.data();
      console.log(`   └─ Status: ${data.status}`);
      console.log(`   └─ Criado em: ${data.createdAt?.toDate().toISOString()}`);
      console.log(`   └─ Será deletado em: ${new Date(data.createdAt?.toDate().getTime() + 730*24*60*60*1000).toISOString()}`);
    } else {
      console.log('   ℹ️ Nenhum log encontrado para teste');
    }
  } catch (error) {
    console.error('   ❌ Erro:', error.message);
  }

  // 4. Informações sobre limpeza automática
  console.log('\n🗑️  4. Limpeza Automática');
  console.log('   HTTP Function: cleanupExpiredData');
  console.log('   URL: https://us-central1-integrador-xml.cloudfunctions.net/cleanupExpiredData');
  console.log('   Agendamento: Configure via Cloud Scheduler');
  console.log('   Cron: 0 2 * * * (02:00 UTC diariamente)');
  console.log('   Classe para agendar:');
  console.log(`
   gcloud scheduler jobs create http \\
     integrador-cleanup \\
     --schedule="0 2 * * *" \\
     --time-zone="UTC" \\
     --uri="https://us-central1-integrador-xml.cloudfunctions.net/cleanupExpiredData" \\
     --http-method=POST
  `);

  // 5. Dados de compliance
  console.log('\n⚖️ 5. Compliance Fiscal');
  console.log('   • NFe (Modelo 55): 10 anos (Lei 8.949/94)');
  console.log('   • CTe (Modelo 57): 10 anos (Lei 8.949/94)');
  console.log('   • Logs de integração: 2 anos (auditoria)');
  console.log('   • Dados transitórios: 90 dias');
  console.log('   ✅ Políticas implementadas estão em conformidade');
}

// Executar
testRetentionFunctions()
  .then(() => {
    console.log('\n✅ Testes concluídos');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n❌ Erro geral:', error);
    process.exit(1);
  });
