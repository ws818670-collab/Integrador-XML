/**
 * Script para verificar logs no Firestore
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function checkLogs() {
  console.log('🔍 Verificando logs no Firestore...\n');

  try {
    const logsSnapshot = await db.collection('integration_logs').orderBy('createdAt', 'desc').limit(10).get();
    
    console.log(`📊 Total de logs encontrados: ${logsSnapshot.size}\n`);

    if (logsSnapshot.empty) {
      console.log('❌ Nenhum log encontrado na collection integration_logs');
      return;
    }

    logsSnapshot.forEach((doc, index) => {
      const data = doc.data();
      console.log(`\n${index + 1}. Log ID: ${doc.id}`);
      console.log(`   - fileName: ${data.fileName}`);
      console.log(`   - modelo: ${data.modelo}`);
      console.log(`   - status: ${data.status}`);
      console.log(`   - userId: ${data.userId || '❌ SEM userId'}`);
      console.log(`   - createdAt: ${data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : 'N/A'}`);
      
      if (!data.userId) {
        console.log(`   ⚠️ Este log NÃO TEM userId - Cintya não consegue ver`);
      }
    });

    console.log('\n\n✅ Verificação concluída!');

  } catch (error) {
    console.error('❌ Erro:', error);
  } finally {
    process.exit(0);
  }
}

checkLogs();
