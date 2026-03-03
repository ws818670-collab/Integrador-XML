#!/usr/bin/env node

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const serviceAccountPath = path.join(__dirname, '..', 'account service key.json');

if (!fs.existsSync(serviceAccountPath)) {
  console.error('ERRO: arquivo "account service key.json" nao encontrado.');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const { Timestamp } = admin.firestore;

const args = process.argv.slice(2);
const options = {
  commit: false,
};

if (args.includes('--commit')) {
  options.commit = true;
}

function unique(list) {
  return Array.from(new Set(list));
}

async function run() {
  console.log('--- Backfill allowedClientIds ---');
  console.log(`Modo: ${options.commit ? 'COMMIT' : 'DRY-RUN'}`);
  console.log('');

  const groupsSnapshot = await db.collection('groups').get();
  const groupClientMap = new Map();

  groupsSnapshot.docs.forEach((doc) => {
    const data = doc.data() || {};
    const clientIds = Array.isArray(data.clientIds) ? data.clientIds : [];
    groupClientMap.set(doc.id, clientIds);
  });

  const usersSnapshot = await db.collection('users').get();
  let updated = 0;
  let skipped = 0;

  for (const userDoc of usersSnapshot.docs) {
    const data = userDoc.data() || {};
    const directClientIds = Array.isArray(data.clientIds) ? data.clientIds : [];
    const groupIds = Array.isArray(data.groupIds) ? data.groupIds : [];

    const groupClientIds = groupIds.flatMap((groupId) => groupClientMap.get(groupId) || []);
    const allowedClientIds = unique([...directClientIds, ...groupClientIds]);

    const currentAllowed = Array.isArray(data.allowedClientIds) ? data.allowedClientIds : [];
    const currentSet = unique(currentAllowed);

    const same =
      allowedClientIds.length === currentSet.length &&
      allowedClientIds.every((value) => currentSet.includes(value));

    if (same) {
      skipped += 1;
      continue;
    }

    if (options.commit) {
      await db.collection('users').doc(userDoc.id).update({
        allowedClientIds,
        updatedAt: Timestamp.now(),
      });
    }

    updated += 1;
    console.log(`Atualizado: ${userDoc.id} (${allowedClientIds.length} tenants)`);
  }

  console.log('');
  console.log(`Usuarios atualizados: ${updated}`);
  console.log(`Usuarios sem alteracao: ${skipped}`);
  console.log('Concluido.');
  process.exit(0);
}

run().catch((error) => {
  console.error('ERRO:', error);
  process.exit(1);
});
