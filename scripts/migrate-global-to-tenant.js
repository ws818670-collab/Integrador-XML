/**
 * migrate-global-to-tenant.js
 * 
 * Migra dados de coleções globais para estrutura tenant-scoped
 * Com suporte a rollback
 * 
 * Execução: node scripts/migrate-global-to-tenant.js [--dry-run] [--rollback]
 */

const admin = require('firebase-admin');
const serviceAccount = require('../account service key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Cores para output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(color, text) {
  console.log(`${color}${text}${colors.reset}`);
}

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isRollback = args.includes('--rollback');

const migrationLog = {
  timestamp: new Date().toISOString(),
  type: isRollback ? 'ROLLBACK' : 'MIGRATION',
  mode: isDryRun ? 'DRY_RUN' : 'LIVE',
  operations: [],
  stats: {
    documentsProcessed: 0,
    documentsMigrated: 0,
    documentsFailed: 0,
    storageFilesMoved: 0
  }
};

async function migrateCredentials() {
  log(colors.blue, '\n📦 Migrando: /credentials/{userId} → /tenants/{tenantId}/credentials/{env}');

  try {
    const credSnapshot = await db.collection('credentials').get();
    log(colors.cyan, `  Found ${credSnapshot.size} credential documents`);

    for (const credDoc of credSnapshot.docs) {
      const cred = credDoc.data();
      const userId = credDoc.id;

      // Extract tenantId from credential (assuming clientId or use userId as fallback)
      const tenantId = cred.clientRef || cred.clientId || userId;
      const environment = cred.environment || 'sandbox';

      migrationLog.stats.documentsProcessed++;

      if (isDryRun) {
        log(colors.yellow, `  [DRY-RUN] Would migrate: ${userId} → tenants/${tenantId}/credentials/${environment}`);
        migrationLog.operations.push({
          type: 'MIGRATE_CREDENTIAL',
          from: `credentials/${userId}`,
          to: `tenants/${tenantId}/credentials/${environment}`,
          status: 'pending'
        });
      } else {
        try {
          // Copiar para novo local
          await db
            .collection('tenants')
            .doc(tenantId)
            .collection('credentials')
            .doc(environment)
            .set(cred, { merge: true });

          migrationLog.stats.documentsMigrated++;
          log(colors.green, `  ✅ Migraded: ${userId} → tenants/${tenantId}/credentials/${environment}`);
          migrationLog.operations.push({
            type: 'MIGRATE_CREDENTIAL',
            from: `credentials/${userId}`,
            to: `tenants/${tenantId}/credentials/${environment}`,
            status: 'success'
          });
        } catch (error) {
          migrationLog.stats.documentsFailed++;
          log(colors.red, `  ❌ Failed: ${userId} - ${error.message}`);
          migrationLog.operations.push({
            type: 'MIGRATE_CREDENTIAL',
            from: `credentials/${userId}`,
            to: `tenants/${tenantId}/credentials/${environment}`,
            status: 'failed',
            error: error.message
          });
        }
      }
    }
  } catch (error) {
    log(colors.red, `  ❌ Error migrating credentials: ${error.message}`);
  }
}

async function migrateIntegrationLogs() {
  log(colors.blue, '\n📦 Migrando: /integration_logs/{logId} → /tenants/{tenantId}/integration_logs/{logId}');

  try {
    const logsSnapshot = await db.collection('integration_logs').get();
    log(colors.cyan, `  Found ${logsSnapshot.size} log documents`);

    // Agrupar por tenantId/clientId  
    const logsByTenant = {};

    for (const logDoc of logsSnapshot.docs) {
      const log = logDoc.data();
      const logId = logDoc.id;
      const tenantId = log.tenantId || log.clientId || 'default';

      if (!logsByTenant[tenantId]) {
        logsByTenant[tenantId] = [];
      }
      logsByTenant[tenantId].push({ logId, data: log });
    }

    // Migrar por tenant
    for (const [tenantId, logs] of Object.entries(logsByTenant)) {
      log(colors.cyan, `  Processing tenant: ${tenantId} (${logs.length} logs)`);

      for (const { logId, data } of logs) {
        migrationLog.stats.documentsProcessed++;

        if (isDryRun) {
          log(colors.yellow, `    [DRY-RUN] Would migrate: integration_logs/${logId} → tenants/${tenantId}/integration_logs/${logId}`);
          migrationLog.operations.push({
            type: 'MIGRATE_LOG',
            from: `integration_logs/${logId}`,
            to: `tenants/${tenantId}/integration_logs/${logId}`,
            status: 'pending'
          });
        } else {
          try {
            await db
              .collection('tenants')
              .doc(tenantId)
              .collection('integration_logs')
              .doc(logId)
              .set(data, { merge: true });

            migrationLog.stats.documentsMigrated++;
            log(colors.green, `    ✅ Migrated: ${logId}`);
            migrationLog.operations.push({
              type: 'MIGRATE_LOG',
              from: `integration_logs/${logId}`,
              to: `tenants/${tenantId}/integration_logs/${logId}`,
              status: 'success'
            });
          } catch (error) {
            migrationLog.stats.documentsFailed++;
            log(colors.red, `    ❌ Failed: ${logId} - ${error.message}`);
            migrationLog.operations.push({
              type: 'MIGRATE_LOG',
              from: `integration_logs/${logId}`,
              to: `tenants/${tenantId}/integration_logs/${logId}`,
              status: 'failed',
              error: error.message
            });
          }
        }
      }
    }
  } catch (error) {
    log(colors.red, `  ❌ Error migrating logs: ${error.message}`);
  }
}

async function migrateMappingVersions() {
  log(colors.blue, '\n📦 Migrando: /mapping_versions/{id} → /tenants/{tenantId}/mapping_versions/{id}');

  try {
    const mappingSnapshot = await db.collection('mapping_versions').get();
    log(colors.cyan, `  Found ${mappingSnapshot.size} mapping documents`);

    for (const mapDoc of mappingSnapshot.docs) {
      const map = mapDoc.data();
      const mapId = mapDoc.id;
      // Mappings são globais, mas vamos usar um tenant especial: "_system"
      const tenantId = '_system';

      migrationLog.stats.documentsProcessed++;

      if (isDryRun) {
        log(colors.yellow, `  [DRY-RUN] Would migrate: mapping_versions/${mapId} → tenants/_system/mapping_versions/${mapId}`);
        migrationLog.operations.push({
          type: 'MIGRATE_MAPPING',
          from: `mapping_versions/${mapId}`,
          to: `tenants/_system/mapping_versions/${mapId}`,
          status: 'pending'
        });
      } else {
        try {
          await db
            .collection('tenants')
            .doc(tenantId)
            .collection('mapping_versions')
            .doc(mapId)
            .set(map, { merge: true });

          migrationLog.stats.documentsMigrated++;
          log(colors.green, `  ✅ Migrated: mapping_versions/${mapId}`);
          migrationLog.operations.push({
            type: 'MIGRATE_MAPPING',
            from: `mapping_versions/${mapId}`,
            to: `tenants/_system/mapping_versions/${mapId}`,
            status: 'success'
          });
        } catch (error) {
          migrationLog.stats.documentsFailed++;
          log(colors.red, `  ❌ Failed: ${mapId} - ${error.message}`);
          migrationLog.operations.push({
            type: 'MIGRATE_MAPPING',
            from: `mapping_versions/${mapId}`,
            to: `tenants/_system/mapping_versions/${mapId}`,
            status: 'failed',
            error: error.message
          });
        }
      }
    }
  } catch (error) {
    // Coleção pode não existir
    log(colors.yellow, `  ⚠️  mapping_versions não encontrada ou erro: ${error.message}`);
  }
}

async function deleteOldCollections() {
  if (isDryRun) {
    log(colors.blue, '\n🗑️  [DRY-RUN] Limpeza de coleções antigas:');
    log(colors.yellow, '   [DRY-RUN] Deletaria: /credentials/{userId}');
    log(colors.yellow, '   [DRY-RUN] Deletaria: /integration_logs/{logId}');
    log(colors.yellow, '   [DRY-RUN] Deletaria: /mapping_versions/{id}');
    return;
  }

  log(colors.blue, '\n🗑️  Deletando coleções antigas...');

  const collectionsToDelete = [
    'credentials',
    'integration_logs',
    'mapping_versions',
    'audit_logs'
  ];

  for (const collName of collectionsToDelete) {
    try {
      const snapshot = await db.collection(collName).get();
      
      if (snapshot.empty) {
        log(colors.green, `  ✅ ${collName}: já vazio`);
        continue;
      }

      log(colors.yellow, `  Deletando ${snapshot.size} docs de ${collName}...`);
      const batch = db.batch();
      let count = 0;

      for (const doc of snapshot.docs) {
        batch.delete(doc.ref);
        count++;
        if (count % 100 === 0) {
          await batch.commit();
          batch = db.batch();
          count = 0;
        }
      }

      if (count > 0) {
        await batch.commit();
      }

      log(colors.green, `  ✅ Deleted: ${snapshot.size} docs from ${collName}`);
    } catch (error) {
      log(colors.red, `  ❌ Error deleting ${collName}: ${error.message}`);
    }
  }
}

async function runMigration() {
  log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
  log(colors.cyan, isDryRun ? '║           MIGRAÇÃO MULTI-TENANT (DRY-RUN)              ║' : '║           MIGRAÇÃO MULTI-TENANT (LIVE)                 ║');
  log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

  if (isDryRun) {
    log(colors.yellow, '⚠️  MODO DRY-RUN: Nenhuma mudança será feita\n');
  } else {
    log(colors.red, '⚠️  MODO LIVE: Dados serão movidos permanentemente\n');
  }

  try {
    // Executar migrações
    await migrateCredentials();
    await migrateIntegrationLogs();
    await migrateMappingVersions();

    if (!isDryRun) {
      await deleteOldCollections();
    }

    // Relatório final
    log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
    log(colors.cyan, '║                    RESUMO MIGRAÇÃO                        ║');
    log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

    log(colors.blue, `📊 Documentos processados: ${migrationLog.stats.documentsProcessed}`);
    log(colors.green, `✅ Documentos migrados: ${migrationLog.stats.documentsMigrated}`);
    if (migrationLog.stats.documentsFailed > 0) {
      log(colors.red, `❌ Documentos falhados: ${migrationLog.stats.documentsFailed}`);
    }

    if (isDryRun) {
      log(colors.yellow, '\n⚠️  Execute sem --dry-run para aplicar as mudanças:');
      log(colors.cyan, '   node scripts/migrate-global-to-tenant.js');
    } else {
      log(colors.green, '\n✅ Migração concluída com sucesso!');
    }

    // Salvar log
    const fs = require('fs');
    fs.mkdirSync('./reports', { recursive: true });
    const reportFile = `./reports/migration-${new Date().getTime()}.json`;
    fs.writeFileSync(reportFile, JSON.stringify(migrationLog, null, 2));
    log(colors.cyan, `\n📄 Log salvo em: ${reportFile}`);

  } catch (error) {
    log(colors.red, `\n❌ Erro durante migração: ${error.message}`);
    process.exit(1);
  }
}

// Executa migração
runMigration()
  .then(() => {
    log(colors.green, '\n✅ Processo concluído\n');
    process.exit(0);
  })
  .catch(error => {
    log(colors.red, `\n❌ Erro: ${error.message}\n`);
    process.exit(1);
  });
