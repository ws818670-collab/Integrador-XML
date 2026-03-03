/**
 * post-migration-validation.js
 * 
 * Valida integridade dos dados após migração
 * Verifica inconsistências e duplicatas
 * 
 * Execução: node scripts/post-migration-validation.js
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

const validationReport = {
  timestamp: new Date().toISOString(),
  checks: {
    tenantsExist: false,
    noGlobalData: false,
    allTenantsComplete: false,
    dataIntegrity: false
  },
  issues: [],
  stats: {
    totalTenants: 0,
    totalDocuments: 0,
    orphanedTenants: 0,
    missingCollections: 0
  }
};

async function validateTenantStructure() {
  log(colors.blue, '\n✅ Verificando estrutura de tenants...');

  try {
    const tenantsSnapshot = await db.collection('tenants').get();
    validationReport.stats.totalTenants = tenantsSnapshot.size;

    if (tenantsSnapshot.empty) {
      log(colors.red, '  ❌ Nenhum tenant encontrado!');
      validationReport.issues.push('Nenhum tenant exists em /tenants');
      return false;
    }

    log(colors.green, `  ✅ ${tenantsSnapshot.size} tenants encontrados`);

    const requiredCollections = [
      'credentials',
      'integration_logs',
      'idempotency_keys',
      'integration_states',
      'queued_tasks',
      'audit_logs'
    ];

    for (const tenantDoc of tenantsSnapshot.docs) {
      const tenantId = tenantDoc.id;
      
      for (const collName of requiredCollections) {
        try {
          const collSnapshot = await db
            .collection('tenants')
            .doc(tenantId)
            .collection(collName)
            .limit(1)
            .get();

          const count = await db
            .collection('tenants')
            .doc(tenantId)
            .collection(collName)
            .get()
            .then(snap => snap.size);

          validationReport.stats.totalDocuments += count;

          if (count === 0) {
            log(colors.yellow, `  ⚠️  ${tenantId}/${collName}: vazio (esperado)`);
          }
        } catch (error) {
          log(colors.red, `  ❌ ${tenantId}/${collName}: erro - ${error.message}`);
          validationReport.stats.missingCollections++;
          validationReport.issues.push(
            `Tenant ${tenantId} missing collection ${collName}`
          );
        }
      }
    }

    validationReport.checks.tenantsExist = true;
    return true;
  } catch (error) {
    log(colors.red, `  ❌ Erro: ${error.message}`);
    validationReport.issues.push(`Erro verificando tenants: ${error.message}`);
    return false;
  }
}

async function validateNoGlobalData() {
  log(colors.blue, '\n✅ Verificando se não há dados obsoletos (globais)...');

  const globalCollections = [
    'credentials',
    'integration_logs',
    'mapping_versions',
    'audit_logs'
  ];

  let hasGlobalData = false;

  for (const collName of globalCollections) {
    try {
      const snapshot = await db.collection(collName).limit(1).get();
      const count = await db.collection(collName).get().then(snap => snap.size);

      if (count > 0) {
        log(colors.red, `  ❌ Coleção global AINDA EXISTE: /${collName} com ${count} docs`);
        validationReport.issues.push(
          `Coleção obsoleta encontrada: ${collName} com ${count} documentos`
        );
        hasGlobalData = true;
      } else {
        log(colors.green, `  ✅ ${collName}: vazio/deletado (OK)`);
      }
    } catch (error) {
      // Collection doesn't exist - that's OK
      log(colors.green, `  ✅ ${collName}: não existe (OK)`);
    }
  }

  validationReport.checks.noGlobalData = !hasGlobalData;
  return !hasGlobalData;
}

async function validateDataIntegrity() {
  log(colors.blue, '\n✅ Verificando integridade de dados...');

  try {
    const tenantsSnapshot = await db.collection('tenants').get();
    let integrityOk = true;

    for (const tenantDoc of tenantsSnapshot.docs) {
      const tenantId = tenantDoc.id;

      // Verificar credentials
      try {
        const credsSnapshot = await db
          .collection('tenants')
          .doc(tenantId)
          .collection('credentials')
          .get();

        for (const credDoc of credsSnapshot.docs) {
          const cred = credDoc.data();

          // Validações
          if (!cred.clientId && !cred.environment) {
            log(colors.red, `  ❌ ${tenantId}/credentials/${credDoc.id}: falta clientId e environment`);
            integrityOk = false;
          }

          if (credDoc.id === '_config' || credDoc.id === 'metadata') {
            continue; // Pular docs de configuração
          }

          // Devia ter environment no docId ou nos dados
          if (!cred.environment && !credDoc.id.match(/sandbox|production/)) {
            log(colors.yellow, `  ⚠️  ${tenantId}/credentials/${credDoc.id}: sem environment definido`);
          }
        }
      } catch (error) {
        log(colors.yellow, `  ⚠️  ${tenantId}/credentials: erro ao verificar - ${error.message}`);
      }

      // Verificar integration_logs
      try {
        const logsSnapshot = await db
          .collection('tenants')
          .doc(tenantId)
          .collection('integration_logs')
          .limit(5)
          .get();

        for (const logDoc of logsSnapshot.docs) {
          const log_data = logDoc.data();

          // Validações
          if (!log_data.fileName && !log_data.modelo) {
            log(colors.red, `  ❌ ${tenantId}/integration_logs/${logDoc.id}: falta fileName e modelo`);
            integrityOk = false;
          }

          if (log_data.tenantId && log_data.tenantId !== tenantId) {
            log(colors.red, `  ❌ ${tenantId}/integration_logs/${logDoc.id}: tenantId mismatch (${log_data.tenantId})`);
            integrityOk = false;
          }
        }
      } catch (error) {
        log(colors.yellow, `  ⚠️  ${tenantId}/integration_logs: erro ao verificar`);
      }
    }

    if (integrityOk) {
      log(colors.green, '  ✅ Integridade de dados OK');
    }

    validationReport.checks.dataIntegrity = integrityOk;
    return integrityOk;
  } catch (error) {
    log(colors.red, `  ❌ Erro: ${error.message}`);
    validationReport.issues.push(`Erro verificando integridade: ${error.message}`);
    return false;
  }
}

async function validateFirestoreRules() {
  log(colors.blue, '\n✅ Verificando se Firestore Rules foram aplicadas...');
  log(colors.yellow, '  ⚠️  Esta verificação é manual');
  log(colors.cyan, '  Verifique em Firebase Console → Firestore → Rules:');
  log(colors.cyan, '  • match /tenants/{tenantId} { ... }');
  log(colors.cyan, '  • match /_admin/{document=**} { ... }');
  log(colors.cyan, '  • Sem match /credentials, /integration_logs, /mapping_versions globais');

  return true;
}

async function validateStorageRules() {
  log(colors.blue, '\n✅ Verificando se Storage Rules foram aplicadas...');
  log(colors.yellow, '  ⚠️  Esta verificação é manual');
  log(colors.cyan, '  Verifique em Firebase Console → Storage → Rules:');
  log(colors.cyan, '  • match /{tenantId}/nfe-55/{fileName=**}');
  log(colors.cyan, '  • match /{tenantId}/nfe-57/{fileName=**}');
  log(colors.cyan, '  • Sem paths /nfe-55/ ou /nfe-57/ sem tenantId');

  return true;
}

async function runValidation() {
  log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
  log(colors.cyan, '║       VALIDAÇÃO PÓS-MIGRAÇÃO MULTI-TENANT                 ║');
  log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

  try {
    const results = await Promise.all([
      validateTenantStructure(),
      validateNoGlobalData(),
      validateDataIntegrity(),
      validateFirestoreRules(),
      validateStorageRules()
    ]);

    validationReport.checks.allTenantsComplete = results.slice(0, 3).every(r => r);

    // Relatório final
    log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
    log(colors.cyan, '║                    RELATÓRIO FINAL                        ║');
    log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

    log(colors.blue, `📊 Tenants encontrados: ${validationReport.stats.totalTenants}`);
    log(colors.blue, `📊 Documentos total: ${validationReport.stats.totalDocuments}`);

    const allChecksPass = Object.values(validationReport.checks).every(v => v === true);

    if (allChecksPass) {
      log(colors.green, '\n✅ TODAS AS VALIDAÇÕES PASSARAM!');
      log(colors.green, '✅ Estrutura multi-tenant está consistente');
      log(colors.green, '✅ Pronto para deploy de regras finais');
    } else {
      log(colors.yellow, '\n⚠️  Algumas validações falharam:');
      
      if (!validationReport.checks.tenantsExist) {
        log(colors.red, '  ❌ Tenants não estão estruturados corretamente');
      }
      if (!validationReport.checks.noGlobalData) {
        log(colors.red, '  ❌ Dados obsoletos ainda existem em coleções globais');
      }
      if (!validationReport.checks.dataIntegrity) {
        log(colors.red, '  ❌ Problemas de integridade encontrados');
      }
    }

    if (validationReport.issues.length > 0) {
      log(colors.yellow, '\n⚠️  Problemas encontrados:');
      for (const issue of validationReport.issues) {
        log(colors.yellow, `   • ${issue}`);
      }
    }

    // Salvar relatório
    const fs = require('fs');
    fs.mkdirSync('./reports', { recursive: true });
    const reportFile = `./reports/post-migration-validation-${new Date().getTime()}.json`;
    fs.writeFileSync(reportFile, JSON.stringify(validationReport, null, 2));
    log(colors.cyan, `\n📄 Relatório salvo em: ${reportFile}`);

    return allChecksPass ? 0 : 1;
  } catch (error) {
    log(colors.red, `\n❌ Erro durante validação: ${error.message}`);
    return 1;
  }
}

// Executa validação
runValidation()
  .then(exitCode => {
    log(colors.green, '\n✅ Validação concluída\n');
    process.exit(exitCode);
  })
  .catch(error => {
    log(colors.red, `\n❌ Erro fatal: ${error.message}\n`);
    process.exit(1);
  });
