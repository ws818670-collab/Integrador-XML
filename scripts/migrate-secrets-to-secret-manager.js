#!/usr/bin/env node

/**
 * Script para migrar clientSecrets do Firestore para Secret Manager
 * 
 * USO:
 *   node scripts/migrate-secrets-to-secret-manager.js         # dry-run
 *   node scripts/migrate-secrets-to-secret-manager.js --commit # migra de verdade
 *   node scripts/migrate-secrets-to-secret-manager.js --commit --delete-from-firestore # migra e remove do Firestore
 */

const admin = require('firebase-admin');
const { SecretManagerServiceClient } = require('@google-cloud/secret-manager');

// Inicializar Firebase Admin
const serviceAccount = require('../account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'integrador-xml'
});

const db = admin.firestore();
const secretClient = new SecretManagerServiceClient();
const projectId = 'integrador-xml';

// Argumentos
const args = process.argv.slice(2);
const commit = args.includes('--commit');
const deleteFromFirestore = args.includes('--delete-from-firestore');

console.log('🔐 === Migração de Secrets para Secret Manager ===\n');
console.log(`Modo: ${commit ? 'COMMIT' : 'DRY-RUN'}`);
console.log(`Deletar do Firestore: ${deleteFromFirestore ? 'SIM' : 'NÃO'}\n`);

async function getSecretName(tenantId, environment) {
  return `avalara-${tenantId}-${environment}`;
}

async function saveSecret(tenantId, environment, clientSecret) {
  const secretName = await getSecretName(tenantId, environment);
  const parent = `projects/${projectId}`;

  try {
    // Criar secret se não existir
    await secretClient.createSecret({
      parent,
      secretId: secretName,
      secret: {
        replication: { automatic: {} },
      },
    });
    console.log(`  ✅ Secret criado: ${secretName}`);
  } catch (error) {
    if (!error.message?.includes('ALREADY_EXISTS')) {
      throw error;
    }
    console.log(`  ℹ️  Secret já existe: ${secretName}`);
  }

  // Adicionar versão
  const secretPath = `projects/${projectId}/secrets/${secretName}`;
  await secretClient.addSecretVersion({
    parent: secretPath,
    payload: {
      data: Buffer.from(clientSecret, 'utf8'),
    },
  });

  console.log(`  ✅ Secret salvo no Secret Manager`);
}

async function main() {
  try {
    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    // Buscar todos tenants
    const tenantsSnapshot = await db.collection('tenants').get();

    console.log(`📦 Encontrados ${tenantsSnapshot.size} tenants\n`);

    for (const tenantDoc of tenantsSnapshot.docs) {
      const tenantId = tenantDoc.id;
      console.log(`\n🏢 Tenant: ${tenantId}`);

      // Buscar credenciais do tenant
      const credentialsSnapshot = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('credentials')
        .get();

      if (credentialsSnapshot.empty) {
        console.log(`  ⏭️  Sem credenciais`);
        skipped++;
        continue;
      }

      for (const credDoc of credentialsSnapshot.docs) {
        const environment = credDoc.id; // 'sandbox' ou 'production'
        const data = credDoc.data();

        console.log(`  📋 Environment: ${environment}`);

        // Verificar se tem clientSecret no Firestore
        if (!data.clientSecret) {
          console.log(`  ⏭️  Sem clientSecret no Firestore (já pode estar no Secret Manager)`);
          skipped++;
          continue;
        }

        console.log(`  🔑 clientId: ${data.clientId}`);
        console.log(`  🔐 clientSecret: ${data.clientSecret.substring(0, 10)}...`);

        if (commit) {
          try {
            // Migrar para Secret Manager
            await saveSecret(tenantId, environment, data.clientSecret);

            // Atualizar Firestore (remover clientSecret, adicionar hasSecret: true)
            const updateData = {
              hasSecret: true,
              migratedToSecretManager: admin.firestore.Timestamp.now(),
            };

            if (deleteFromFirestore) {
              updateData.clientSecret = admin.firestore.FieldValue.delete();
              console.log(`  🗑️  clientSecret removido do Firestore`);
            } else {
              console.log(`  ⚠️  clientSecret mantido no Firestore (remova com --delete-from-firestore)`);
            }

            await db
              .collection('tenants')
              .doc(tenantId)
              .collection('credentials')
              .doc(environment)
              .update(updateData);

            migrated++;
            console.log(`  ✅ Migrado com sucesso`);
          } catch (error) {
            console.error(`  ❌ Erro ao migrar: ${error.message}`);
            errors++;
          }
        } else {
          console.log(`  📝 [DRY-RUN] Seria migrado para Secret Manager`);
          migrated++;
        }
      }
    }

    console.log(`\n\n📊 === Resumo ===`);
    console.log(`Migrados: ${migrated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Errors: ${errors}`);
    console.log(`\n${commit ? '✅ Concluído' : '📝 DRY-RUN - Execute com --commit para aplicar'}`);

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Erro fatal:', error);
    process.exit(1);
  }
}

main();
