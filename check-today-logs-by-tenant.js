const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'integrador-xml',
  });
}

const db = admin.firestore();

function formatDate(value) {
  if (!value) return 'N/A';
  if (value.toDate) return value.toDate().toLocaleString('pt-BR');
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('pt-BR') : 'N/A';
}

async function main() {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

    console.log('🔎 Verificando logs por tenant...');
    console.log(`📅 Agora: ${now.toLocaleString('pt-BR')}`);
    console.log(`📅 Início do dia: ${startOfDay.toLocaleString('pt-BR')}\n`);

    const tenantsSnap = await db.collection('tenants').get();
    console.log(`🏢 Tenants encontrados: ${tenantsSnap.size}\n`);

    let grandTotalToday = 0;

    for (const tenantDoc of tenantsSnap.docs) {
      const tenantId = tenantDoc.id;
      const tenantName = tenantDoc.data()?.name || tenantId;

      const logsRef = db.collection('tenants').doc(tenantId).collection('integration_logs');

      const todaySnap = await logsRef
        .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(startOfDay))
        .orderBy('createdAt', 'desc')
        .get();

      const latestSnap = await logsRef.orderBy('createdAt', 'desc').limit(1).get();
      const latestLog = latestSnap.empty ? null : latestSnap.docs[0].data();
      const latestId = latestSnap.empty ? '-' : latestSnap.docs[0].id;

      grandTotalToday += todaySnap.size;

      console.log(`• ${tenantName} (${tenantId})`);
      console.log(`  - Logs hoje: ${todaySnap.size}`);
      console.log(`  - Último log: ${latestLog ? formatDate(latestLog.createdAt) : 'nenhum'}`);
      console.log(`  - Último ID: ${latestId}`);

      if (!todaySnap.empty) {
        const sample = todaySnap.docs[0].data();
        console.log(`  - Exemplo de hoje: ${sample.fileName || 'sem fileName'} | ${sample.modelo || 'sem modelo'} | ${sample.status || 'sem status'} | ${formatDate(sample.createdAt)}`);
      }

      console.log('');
    }

    console.log(`✅ Total de logs de hoje (todos os tenants): ${grandTotalToday}`);

    if (grandTotalToday === 0) {
      console.log('⚠️ Não há logs gravados hoje em tenants/integration_logs.');
      console.log('   Se você processou arquivo hoje, pode ter sido em outro ambiente/projeto ou o processamento não chegou a criar log.');
    }
  } catch (error) {
    console.error('❌ Erro ao consultar logs:', error.message);
  } finally {
    await admin.app().delete();
  }
}

main();
