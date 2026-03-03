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
  console.log('🧹 Limpando collection integration_logs...');
  let totalDeleted = 0;

  while (true) {
    const deleted = await deleteCollectionBatch(db.collection('integration_logs'));
    totalDeleted += deleted;
    if (deleted === 0) break;
    console.log(`✅ Apagados ${deleted} logs...`);
  }

  console.log(`✅ Concluído. Total apagado: ${totalDeleted}`);
  process.exit(0);
}

clearIntegrationLogs().catch((error) => {
  console.error('❌ Erro ao apagar logs:', error);
  process.exit(1);
});
