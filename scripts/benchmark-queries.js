/**
 * benchmark-queries.js
 * 
 * Benchmark de queries antes e depois da migração
 * Mede latência e performance
 * 
 * Execução: node scripts/benchmark-queries.js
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

const benchmarkResults = {
  timestamp: new Date().toISOString(),
  queries: []
};

async function benchmarkQuery(name, queryFn) {
  const startTime = Date.now();
  try {
    const snapshot = await queryFn();
    const endTime = Date.now();
    const duration = endTime - startTime;

    benchmarkResults.queries.push({
      name,
      duration,
      documentCount: snapshot.size,
      status: 'success'
    });

    log(colors.green, `  ✅ ${name}: ${duration}ms (${snapshot.size} docs)`);
  } catch (error) {
    const endTime = Date.now();
    const duration = endTime - startTime;

    benchmarkResults.queries.push({
      name,
      duration,
      status: 'error',
      error: error.message
    });

    log(colors.red, `  ❌ ${name}: erro - ${error.message}`);
  }
}

async function runBenchmarks() {
  log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
  log(colors.cyan, '║              BENCHMARK DE QUERIES FIRESTORE              ║');
  log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

  // Benchmark: Queries de CREDENCIAIS (nova estrutura)
  log(colors.blue, '\n🔍 Queries de Credenciais (Nova Estrutura):');
  
  // 1. Get credential by tenant + environment
  await benchmarkQuery(
    'Get credential: tenants/{tenantId}/credentials/{env}',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('credentials')
        .doc('sandbox')
        .get()
        .then(doc => ({ size: doc.exists ? 1 : 0 }));
    }
  );

  // 2. List all credentials for tenant
  await benchmarkQuery(
    'List credentials: tenants/{tenantId}/credentials',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('credentials')
        .get();
    }
  );

  // Benchmark: Queries de LOGS (nova estrutura)
  log(colors.blue, '\n🔍 Queries de Integration Logs (Nova Estrutura):');

  // 1. Get logs by tenant (últimos 100)
  await benchmarkQuery(
    'Get logs: tenants/{tenantId}/integration_logs (limit 100)',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();
    }
  );

  // 2. Get logs by status
  await benchmarkQuery(
    'Get logs by status: tenants/{tenantId}/integration_logs + status filter',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .where('status', '==', 'success')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
    }
  );

  // 3. Get logs by modelo
  await benchmarkQuery(
    'Get logs by modelo: tenants/{tenantId}/integration_logs + modelo filter',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .where('modelo', '==', '55')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
    }
  );

  // 4. Get logs by date range
  await benchmarkQuery(
    'Get logs by date range: 7 días atrás',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      
      return db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .where('createdAt', '>=', sevenDaysAgo)
        .orderBy('createdAt', 'desc')
        .get();
    }
  );

  // Benchmark: Queries de ESTADOS (nova estrutura)
  log(colors.blue, '\n🔍 Queries de Integration States (Nova Estrutura):');

  await benchmarkQuery(
    'Get state: tenants/{tenantId}/integration_states/{integrationId}',
    async () => {
      const tenantsSnapshot = await db.collection('tenants').limit(1).get();
      if (tenantsSnapshot.empty) return tenantsSnapshot;
      
      const tenantId = tenantsSnapshot.docs[0].id;
      const statesSnapshot = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_states')
        .limit(1)
        .get();

      return statesSnapshot;
    }
  );

  // Benchmark: Verificar estrutura ANTIGA (legado)
  log(colors.blue, '\n🔍 Verificando Estrutura Antiga (para comparação):');

  await benchmarkQuery(
    'OLD: Get logs (global): /integration_logs (limit 100)',
    async () => {
      try {
        return await db
          .collection('integration_logs')
          .orderBy('createdAt', 'desc')
          .limit(100)
          .get();
      } catch (error) {
        // Collection peut ne pas exister
        return { size: 0 };
      }
    }
  );

  // Relatório final
  log(colors.cyan, '\n╔════════════════════════════════════════════════════════════╗');
  log(colors.cyan, '║                    RESUMO BENCHMARK                       ║');
  log(colors.cyan, '╚════════════════════════════════════════════════════════════╝\n');

  const successfulQueries = benchmarkResults.queries.filter(q => q.status === 'success');
  const failedQueries = benchmarkResults.queries.filter(q => q.status === 'error');

  const avgDuration = successfulQueries.length > 0
    ? (successfulQueries.reduce((sum, q) => sum + q.duration, 0) / successfulQueries.length).toFixed(2)
    : 'N/A';

  const minDuration = successfulQueries.length > 0
    ? Math.min(...successfulQueries.map(q => q.duration))
    : 'N/A';

  const maxDuration = successfulQueries.length > 0
    ? Math.max(...successfulQueries.map(q => q.duration))
    : 'N/A';

  log(colors.blue, `📊 Queries bem-sucedidas: ${successfulQueries.length}`);
  log(colors.cyan, `   Duração média: ${avgDuration}ms`);
  log(colors.cyan, `   Duração mín: ${minDuration}ms`);
  log(colors.cyan, `   Duração máx: ${maxDuration}ms`);

  if (failedQueries.length > 0) {
    log(colors.yellow, `⚠️  Queries falhadas: ${failedQueries.length}`);
    for (const q of failedQueries) {
      log(colors.yellow, `   • ${q.name}: ${q.error}`);
    }
  }

  // Recomendações
  log(colors.cyan, '\n💡 RECOMENDAÇÕES:');
  
  if (avgDuration < 100) {
    log(colors.green, '   ✅ Performance excelente (<100ms)');
  } else if (avgDuration < 500) {
    log(colors.yellow, '   ⚠️  Performance adequada (100-500ms)');
  } else {
    log(colors.red, '   ❌ Performance baixa (>500ms) - considere índices');
  }

  // Salvar relatório
  const fs = require('fs');
  fs.mkdirSync('./reports', { recursive: true });
  const reportFile = `./reports/benchmark-${new Date().getTime()}.json`;
  fs.writeFileSync(reportFile, JSON.stringify(benchmarkResults, null, 2));
  log(colors.cyan, `\n📄 Relatório salvo em: ${reportFile}`);
}

// Executa benchmark
runBenchmarks()
  .then(() => {
    log(colors.green, '\n✅ Benchmark concluído\n');
    process.exit(0);
  })
  .catch(error => {
    log(colors.red, `\n❌ Erro: ${error.message}\n`);
    process.exit(1);
  });
