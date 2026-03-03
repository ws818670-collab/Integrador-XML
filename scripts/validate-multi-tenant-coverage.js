/**
 * validate-multi-tenant-coverage.js
 * 
 * Verifica a cobertura multi-tenant em Firestore
 * Identifica coleções e documentos que estão em estrutura antiga ou nova
 * 
 * Execução: node scripts/validate-multi-tenant-coverage.js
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

async function validateStructure() {
  log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
  log(colors.cyan, '║     VALIDAÇÃO DE COBERTURA MULTI-TENANT - FIRESTORE       ║');
  log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

  const report = {
    timestamp: new Date().toISOString(),
    findings: [],
    stats: {
      tenants: {},
      globalCollections: {},
      inconsistencies: []
    },
    summary: {
      tenantsScoped: 0,
      globalData: 0,
      hybrid: 0,
      errors: 0
    }
  };

  try {
    // 1. Verificar estrutura NOVA (tenants/{tenantId}/...)
    log(colors.blue, '🔍 Verificando estrutura NOVA (tenants/{tenantId}/...)');
    const tenantsSnapshot = await db.collection('tenants').get();
    
    for (const tenantDoc of tenantsSnapshot.docs) {
      const tenantId = tenantDoc.id;
      report.stats.tenants[tenantId] = {
        collections: {},
        documentCount: 0,
        issue: null
      };

      log(colors.cyan, `  📦 Tenant: ${tenantId}`);

      // Coleções esperadas por tenant
      const expectedCollections = [
        'credentials',
        'integration_logs',
        'idempotency_keys',
        'integration_states',
        'queued_tasks',
        'audit_logs'
      ];

      for (const collectionName of expectedCollections) {
        try {
          const collSnapshot = await db
            .collection('tenants')
            .doc(tenantId)
            .collection(collectionName)
            .limit(1)
            .get();

          const count = await db
            .collection('tenants')
            .doc(tenantId)
            .collection(collectionName)
            .get()
            .then(snap => snap.size);

          report.stats.tenants[tenantId].collections[collectionName] = count;
          report.stats.tenants[tenantId].documentCount += count;

          if (count > 0) {
            log(colors.green, `    ✅ ${collectionName}: ${count} docs`);
          } else {
            log(colors.yellow, `    ⚠️  ${collectionName}: vazio`);
          }
        } catch (error) {
          log(colors.red, `    ❌ ${collectionName}: erro ao ler`);
          report.stats.tenants[tenantId].issue = `Erro lendo ${collectionName}: ${error.message}`;
          report.summary.errors++;
        }
      }

      report.summary.tenantsScoped += report.stats.tenants[tenantId].documentCount;
    }

    // 2. Verificar estruturas ANTIGAS (globais)
    log(colors.blue, '\n🔍 Verificando estruturas ANTIGAS (globais...)');
    const globalCollectionsToCheck = [
      'credentials',
      'integration_logs',
      'mapping_versions',
      'audit_logs'
    ];

    for (const collName of globalCollectionsToCheck) {
      try {
        const snapshot = await db.collection(collName).limit(1).get();
        const count = await db.collection(collName).get().then(snap => snap.size);

        if (count > 0) {
          log(colors.red, `  ❌ ENCONTRADO (OBSOLETO): /${collName} com ${count} docs`);
          report.stats.globalCollections[collName] = count;
          report.summary.globalData += count;
          report.summary.hybrid++;

          // Amostra de documentos
          const sampleDocs = await db.collection(collName).limit(3).get();
          const samples = sampleDocs.docs.map(doc => ({
            id: doc.id,
            keys: Object.keys(doc.data()),
            sizeInBytes: JSON.stringify(doc.data()).length
          }));

          report.findings.push({
            type: 'OBSOLETE_GLOBAL_COLLECTION',
            collection: collName,
            documentCount: count,
            samples
          });
        } else {
          log(colors.green, `  ✅ ${collName}: vazio (OK)`);
        }
      } catch (error) {
        // Collection doesn't exist - that's fine
        log(colors.green, `  ✅ ${collName}: não existe (OK)`);
      }
    }

    // 3. Verificar Storage paths
    log(colors.blue, '\n🔍 Verificando estrutura Storage...');
    const bucket = admin.storage().bucket();

    // Verificar paths antigos: /nfe-55/{file}
    try {
      const oldNFe55Files = await bucket.getFiles({ prefix: 'nfe-55/', delimiter: '/' });
      if (oldNFe55Files[0] && oldNFe55Files[0].length > 0) {
        log(colors.red, `  ❌ Storage ANTIGO: /nfe-55/ com ${oldNFe55Files[0].length} arquivos`);
        report.summary.globalData += oldNFe55Files[0].length;
        report.findings.push({
          type: 'OBSOLETE_STORAGE_PATH',
          prefix: 'nfe-55/',
          fileCount: oldNFe55Files[0].length
        });
      } else {
        log(colors.green, `  ✅ /nfe-55/: nenhum arquivo antigo`);
      }
    } catch (error) {
      log(colors.yellow, `  ⚠️  Erro ao verificar /nfe-55/: ${error.message}`);
    }

    // Verificar paths novos: /{tenantId}/nfe-55/
    try {
      const allFiles = await bucket.getFiles();
      const tenantPaths = new Set();
      let newFormatCount = 0;

      for (const file of allFiles[0]) {
        if (file.name.match(/^[a-zA-Z0-9_-]+\/nfe-5[57]\//)) {
          tenantPaths.add(file.name.split('/')[0]);
          newFormatCount++;
        }
      }

      if (newFormatCount > 0) {
        log(colors.green, `  ✅ Storage NOVO: ${newFormatCount} arquivos em ${tenantPaths.size} tenants`);
      } else {
        log(colors.yellow, `  ⚠️  Nenhum arquivo em formato novo encontrado`);
      }
    } catch (error) {
      log(colors.yellow, `  ⚠️  Erro ao verificar estrutura nova: ${error.message}`);
    }

    // 4. Gerar relatório final
    log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
    log(colors.cyan, '║                    RELATÓRIO RESUMIDO                       ║');
    log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

    log(colors.green, `✅ Dados em estrutura NOVA (tenant-scoped): ${report.summary.tenantsScoped} docs`);
    log(colors.red, `❌ Dados em estrutura ANTIGA (global): ${report.summary.globalData} docs`);
    log(colors.yellow, `⚠️  Status: ${report.summary.hybrid > 0 ? 'HÍBRIDO - Migração necessária' : 'LIMPO - Pronto para deploy'}`);

    if (report.summary.errors > 0) {
      log(colors.red, `❌ Erros encontrados: ${report.summary.errors}`);
    }

    // 5. Recomendações
    if (report.findings.length > 0) {
      log(colors.yellow, '\n⚠️  RECOMENDAÇÕES:');
      for (const finding of report.findings) {
        if (finding.type === 'OBSOLETE_GLOBAL_COLLECTION') {
          log(colors.yellow, `   • Migrar ${finding.documentCount} docs de /${finding.collection}`);
        } else if (finding.type === 'OBSOLETE_STORAGE_PATH') {
          log(colors.yellow, `   • Reorganizar ${finding.fileCount} arquivos de ${finding.prefix}`);
        }
      }
      log(colors.yellow, '\n   Execute: node scripts/migrate-global-to-tenant.js');
    } else {
      log(colors.green, '\n✅ Estrutura OK - Nenhuma ação necessária');
    }

    // 6. Salvar relatório
    const fs = require('fs');
    const reportFile = `./reports/validation-${new Date().getTime()}.json`;
    fs.mkdirSync('./reports', { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    log(colors.cyan, `\n📄 Relatório salvo em: ${reportFile}`);

  } catch (error) {
    log(colors.red, `\n❌ Erro geral durante validação: ${error.message}`);
    process.exit(1);
  }
}

// Executa validação
validateStructure()
  .then(() => {
    log(colors.green, '\n✅ Validação concluída\n');
    process.exit(0);
  })
  .catch(error => {
    log(colors.red, `\n❌ Erro: ${error.message}\n`);
    process.exit(1);
  });
