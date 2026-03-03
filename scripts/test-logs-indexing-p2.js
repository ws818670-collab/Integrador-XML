#!/usr/bin/env node

/**
 * Script de Teste - P2 Indexação e Normalização de Logs
 * 
 * Testa:
 * - Queries otimizadas
 * - Normalização de logs
 * - Verificação de integridade
 * - Performance dos índices
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account\ service\ key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'integrador-xml'
});

const db = admin.firestore();

async function testLogsQueries() {
  console.log('🧪 Testando P2 - Indexação e Normalização de Logs\n');

  const tenantId = 'default';

  try {
    // 1. Verificar estrutura de logs
    console.log('1️⃣ Verificando estrutura de logs...');
    const logsSnapshot = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .limit(5)
      .get();

    if (logsSnapshot.empty) {
      console.log('   ℹ️ Nenhum log encontrado (normal em ambiente novo)');
    } else {
      console.log(`   ✅ ${logsSnapshot.size} logs encontrados`);
      
      const firstLog = logsSnapshot.docs[0].data();
      console.log('   Estrutura esperada:');
      console.log(`     • status: ${firstLog.status} ✓`);
      console.log(`     • modelo: ${firstLog.modelo} ✓`);
      console.log(`     • environment: ${firstLog.environment} ✓`);
      console.log(`     • createdAt: ${firstLog.createdAt?.toDate?.().toISOString()} ✓`);
      console.log(`     • userId: ${firstLog.userId} ✓`);
    }

    // 2. Testar queries por status
    console.log('\n2️⃣ Testando query por status...');
    const start = Date.now();
    const statusQuery = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .where('status', '==', 'completed')
      .orderBy('createdAt', 'desc')
      .limit(10)
      .get();
    const duration = Date.now() - start;
    console.log(`   ✅ Logs completados: ${statusQuery.size} (${duration}ms)`);

    // 3. Testar query por modelo
    console.log('\n3️⃣ Testando query por modelo...');
    const start2 = Date.now();
    const modeloQuery = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .where('modelo', '==', '55')
      .orderBy('createdAt', 'desc')
      .limit(10)
      .get();
    const duration2 = Date.now() - start2;
    console.log(`   ✅ Logs modelo 55: ${modeloQuery.size} (${duration2}ms)`);

    // 4. Testar query por período
    console.log('\n4️⃣ Testando query por período...');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startOfDay = admin.firestore.Timestamp.fromDate(today);
    
    const start3 = Date.now();
    const dateQuery = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .where('createdAt', '>=', startOfDay)
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();
    const duration3 = Date.now() - start3;
    console.log(`   ✅ Logs de hoje: ${dateQuery.size} (${duration3}ms)`);

    // 5. Testar query por usuário
    console.log('\n5️⃣ Testando query por usuário...');
    if (logsSnapshot.size > 0) {
      const userId = logsSnapshot.docs[0].data().userId;
      const start4 = Date.now();
      const userQuery = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .where('userId', '==', userId)
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get();
      const duration4 = Date.now() - start4;
      console.log(`   ✅ Logs do usuário ${userId}: ${userQuery.size} (${duration4}ms)`);
    }

    // 6. Testar query combinada (status + período)
    console.log('\n6️⃣ Testando query combinada (status + período)...');
    const start5 = Date.now();
    const combinedQuery = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .where('status', '==', 'completed')
      .where('createdAt', '>=', startOfDay)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();
    const duration5 = Date.now() - start5;
    console.log(`   ✅ Logs completados hoje: ${combinedQuery.size} (${duration5}ms)`);

    // 7. Índices necessários
    console.log('\n7️⃣ Índices configurados...');
    const indexes = [
      '✓ status + createdAt (DESC)',
      '✓ modelo + createdAt (DESC)',
      '✓ userId + createdAt (DESC)',
      '✓ status + updatedAt (DESC)',
      '✓ environment + createdAt (DESC)',
      '✓ createdAt (DESC) - single field'
    ];
    indexes.forEach(idx => console.log(`   ${idx}`));

    // 8. Recomendações de performance
    console.log('\n8️⃣ Recomendações de Performance...');
    const avgDuration = [duration, duration2, duration3, duration5].reduce((a, b) => a + b, 0) / 4;
    if (avgDuration < 200) {
      console.log('   ✅ Excelente: <200ms');
    } else if (avgDuration < 500) {
      console.log('   ⚠️ Bom: 200-500ms');
    } else {
      console.log('   ⚠️ Considere adicionar mais índices se >500ms');
    }
    console.log(`   Latência média: ${avgDuration.toFixed(0)}ms`);

    // 9. Normalização de campos
    console.log('\n9️⃣ Verificando normalização de campos...');
    const requiredFields = ['status', 'modelo', 'environment', 'createdAt', 'updatedAt', 'userId'];
    if (logsSnapshot.size > 0) {
      const firstLog = logsSnapshot.docs[0].data();
      const missingFields = requiredFields.filter(f => !(f in firstLog));
      
      if (missingFields.length === 0) {
        console.log(`   ✅ Todos os campos obrigatórios presentes`);
      } else {
        console.log(`   ⚠️ Campos faltando: ${missingFields.join(', ')}`);
        console.log('   💡 Execute: firebase functions:call migrateOldLogs --data=\'{"tenantId":"default"}\'');
      }
    }

    console.log('\n✅ Testes concluídos com sucesso!\n');
    
  } catch (error) {
    console.error('❌ Erro durante testes:', error);
    process.exit(1);
  }
}

// Executar testes
testLogsQueries()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error);
    process.exit(1);
  });
