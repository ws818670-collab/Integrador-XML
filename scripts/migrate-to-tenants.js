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
  deleteSource: false,
  defaultTenantId: null,
  only: null,
};

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--commit') {
    options.commit = true;
  } else if (arg === '--delete-source') {
    options.deleteSource = true;
  } else if (arg === '--default-tenant') {
    options.defaultTenantId = args[i + 1] || null;
    i += 1;
  } else if (arg === '--only') {
    options.only = args[i + 1] || null;
    i += 1;
  }
}

function shouldRun(section) {
  if (!options.only) return true;
  return options.only === section;
}

function parseTenantAndEnvFromId(docId) {
  const parts = docId.split('_');
  if (parts.length < 2) return { tenantId: null, environment: null };
  const environment = parts[parts.length - 1];
  if (environment !== 'sandbox' && environment !== 'production') {
    return { tenantId: null, environment: null };
  }
  const tenantId = parts.slice(0, -1).join('_');
  return { tenantId, environment };
}

async function commitBatch(batch, count) {
  if (count === 0) return;
  await batch.commit();
}

async function migrateCredentials() {
  console.log('Migrando credentials...');
  const snapshot = await db.collection('credentials').get();
  let migrated = 0;
  let skipped = 0;
  let batch = db.batch();
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data() || {};

    let tenantId = data.clientRef || data.tenantId || null;
    let environment = data.environment || null;

    if (!tenantId || !environment) {
      const parsed = parseTenantAndEnvFromId(doc.id);
      if (!tenantId) tenantId = parsed.tenantId;
      if (!environment) environment = parsed.environment;
    }

    if (!tenantId || !environment) {
      if (options.defaultTenantId && environment) {
        tenantId = options.defaultTenantId;
      }
    }

    if (!tenantId || !environment) {
      skipped += 1;
      console.log(`SKIP credentials/${doc.id} (tenantId ou environment ausente)`);
      continue;
    }

    const targetRef = db
      .collection('tenants')
      .doc(tenantId)
      .collection('credentials')
      .doc(environment);

    const payload = {
      ...data,
      environment,
      migratedAt: Timestamp.now(),
      migratedFrom: `credentials/${doc.id}`,
    };

    if (options.commit) {
      batch.set(targetRef, payload, { merge: true });
      if (options.deleteSource) {
        batch.delete(doc.ref);
      }
      batchCount += 1;
      if (batchCount >= 400) {
        await commitBatch(batch, batchCount);
        batch = db.batch();
        batchCount = 0;
      }
    }

    migrated += 1;
  }

  if (options.commit) {
    await commitBatch(batch, batchCount);
  }

  console.log(`credentials migrados: ${migrated}, skipped: ${skipped}`);
}

async function migrateIntegrationLogs() {
  console.log('Migrando integration_logs...');
  const snapshot = await db.collection('integration_logs').get();
  let migrated = 0;
  let skipped = 0;
  let batch = db.batch();
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data() || {};
    const tenantId = data.tenantId || data.clientId || data.clientRef || options.defaultTenantId;

    if (!tenantId) {
      skipped += 1;
      console.log(`SKIP integration_logs/${doc.id} (tenantId ausente)`);
      continue;
    }

    const targetRef = db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .doc(doc.id);

    const payload = {
      ...data,
      migratedAt: Timestamp.now(),
      migratedFrom: `integration_logs/${doc.id}`,
    };

    if (options.commit) {
      batch.set(targetRef, payload, { merge: true });
      if (options.deleteSource) {
        batch.delete(doc.ref);
      }
      batchCount += 1;
      if (batchCount >= 400) {
        await commitBatch(batch, batchCount);
        batch = db.batch();
        batchCount = 0;
      }
    }

    migrated += 1;
  }

  if (options.commit) {
    await commitBatch(batch, batchCount);
  }

  console.log(`integration_logs migrados: ${migrated}, skipped: ${skipped}`);
}

async function migrateMappingVersions() {
  console.log('Migrando mapping_versions...');
  const snapshot = await db.collection('mapping_versions').get();
  let migrated = 0;
  let skipped = 0;
  let batch = db.batch();
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data() || {};
    const tenantId = data.tenantId || data.clientId || data.clientRef || options.defaultTenantId;

    if (!tenantId) {
      skipped += 1;
      console.log(`SKIP mapping_versions/${doc.id} (tenantId ausente)`);
      continue;
    }

    const targetRef = db
      .collection('tenants')
      .doc(tenantId)
      .collection('mapping_versions')
      .doc(doc.id);

    const payload = {
      ...data,
      migratedAt: Timestamp.now(),
      migratedFrom: `mapping_versions/${doc.id}`,
    };

    if (options.commit) {
      batch.set(targetRef, payload, { merge: true });
      if (options.deleteSource) {
        batch.delete(doc.ref);
      }
      batchCount += 1;
      if (batchCount >= 400) {
        await commitBatch(batch, batchCount);
        batch = db.batch();
        batchCount = 0;
      }
    }

    migrated += 1;
  }

  if (options.commit) {
    await commitBatch(batch, batchCount);
  }

  console.log(`mapping_versions migrados: ${migrated}, skipped: ${skipped}`);
}

async function migrateIntegrationResponses() {
  console.log('Migrando integration_responses...');
  const snapshot = await db.collection('integration_responses').get();
  let migrated = 0;
  let skipped = 0;
  let batch = db.batch();
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data() || {};
    const tenantId = data.tenantId || data.clientId || data.clientRef || options.defaultTenantId;

    if (!tenantId) {
      skipped += 1;
      console.log(`SKIP integration_responses/${doc.id} (tenantId ausente)`);
      continue;
    }

    const targetRef = db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_responses')
      .doc(doc.id);

    const payload = {
      ...data,
      migratedAt: Timestamp.now(),
      migratedFrom: `integration_responses/${doc.id}`,
    };

    if (options.commit) {
      batch.set(targetRef, payload, { merge: true });
      if (options.deleteSource) {
        batch.delete(doc.ref);
      }
      batchCount += 1;
      if (batchCount >= 400) {
        await commitBatch(batch, batchCount);
        batch = db.batch();
        batchCount = 0;
      }
    }

    migrated += 1;
  }

  if (options.commit) {
    await commitBatch(batch, batchCount);
  }

  console.log(`integration_responses migrados: ${migrated}, skipped: ${skipped}`);
}

async function run() {
  console.log('--- Migra para tenants ---');
  console.log(`Modo: ${options.commit ? 'COMMIT' : 'DRY-RUN'}`);
  console.log(`defaultTenantId: ${options.defaultTenantId || 'N/A'}`);
  console.log(`deleteSource: ${options.deleteSource ? 'SIM' : 'NAO'}`);
  console.log('');

  if (shouldRun('credentials')) {
    await migrateCredentials();
  }
  if (shouldRun('logs')) {
    await migrateIntegrationLogs();
  }
  if (shouldRun('mappings')) {
    await migrateMappingVersions();
  }
  if (shouldRun('responses')) {
    await migrateIntegrationResponses();
  }

  console.log('Concluido.');
  process.exit(0);
}

run().catch((error) => {
  console.error('ERRO:', error);
  process.exit(1);
});
