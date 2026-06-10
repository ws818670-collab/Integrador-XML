#!/usr/bin/env node

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const serviceAccountPath = path.join(__dirname, '..', 'account service key.json');

if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ Arquivo "account service key.json" não encontrado');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function deleteCollectionBatch(collectionRef, batchSize = 500) {
  const snapshot = await collectionRef.limit(batchSize).get();
  if (snapshot.empty) return 0;

  const batch = db.batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  return snapshot.size;
}

async function clearIntegrationLogs() {
  console.log('🧹 Limpando logs de integração no Firestore...');
  let totalDeletedLegacy = 0;
  let totalDeletedTenants = 0;

  // 1) Coleção legada (raiz)
  console.log('\n📦 Coleção legada: integration_logs');
  while (true) {
    const deleted = await deleteCollectionBatch(db.collection('integration_logs'));
    totalDeletedLegacy += deleted;
    if (deleted === 0) break;
    console.log(`✅ Legado: apagados ${deleted} logs neste lote...`);
  }

  // 2) Subcoleções por tenant
  console.log('\n🏢 Subcoleções por tenant: tenants/{tenantId}/integration_logs');
  const tenantsSnap = await db.collection('tenants').get();
  console.log(`🔎 Tenants encontrados: ${tenantsSnap.size}`);

  for (const tenantDoc of tenantsSnap.docs) {
    const tenantId = tenantDoc.id;
    const logsRef = db.collection('tenants').doc(tenantId).collection('integration_logs');
    let deletedByTenant = 0;

    while (true) {
      const deleted = await deleteCollectionBatch(logsRef);
      deletedByTenant += deleted;
      if (deleted === 0) break;
    }

    totalDeletedTenants += deletedByTenant;
    console.log(`✅ Tenant ${tenantId}: ${deletedByTenant} log(s) apagado(s)`);
  }

  const totalDeleted = totalDeletedLegacy + totalDeletedTenants;
  console.log('\n✅ Limpeza concluída com sucesso!');
  console.log(`   - Legado (integration_logs): ${totalDeletedLegacy}`);
  console.log(`   - Tenants (tenants/*/integration_logs): ${totalDeletedTenants}`);
  console.log(`   - Total geral apagado: ${totalDeleted}`);

  process.exit(0);
}

clearIntegrationLogs().catch((error) => {
  console.error('❌ Erro ao apagar logs:', error);
  process.exit(1);
});
