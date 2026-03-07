/*
 * Exclui credenciais Avalara por tenant + ambiente.
 * - Remove metadata do Firestore: /tenants/{tenantId}/credentials/{environment}
 * - Remove secret do Secret Manager: avalara-{tenantId}-{environment}
 *
 * Uso:
 *   node delete-tenant-credentials.js <tenantId> <sandbox|production>
 *
 * Exemplo:
 *   node delete-tenant-credentials.js 8hL1SuwXKH6c0a9KPEx7 sandbox
 */

const admin = require('firebase-admin');
const { SecretManagerServiceClient } = require('@google-cloud/secret-manager');

const tenantId = process.argv[2];
const environment = process.argv[3];

if (!tenantId || !environment) {
  console.error('Uso: node delete-tenant-credentials.js <tenantId> <sandbox|production>');
  process.exit(1);
}

if (!['sandbox', 'production'].includes(environment)) {
  console.error('Erro: environment deve ser "sandbox" ou "production".');
  process.exit(1);
}

const serviceAccount = require('./account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.project_id,
});

const db = admin.firestore();
const secretClient = new SecretManagerServiceClient();
const projectId = serviceAccount.project_id;

function getSecretName(tid, env) {
  return `avalara-${tid}-${env}`;
}

async function deleteFirestoreCredentialsDoc() {
  const ref = db.collection('tenants').doc(tenantId).collection('credentials').doc(environment);
  const snap = await ref.get();

  if (!snap.exists) {
    console.log(`[Firestore] Nenhum documento encontrado em tenants/${tenantId}/credentials/${environment}`);
    return;
  }

  await ref.delete();
  console.log(`[Firestore] Documento removido: tenants/${tenantId}/credentials/${environment}`);
}

async function deleteSecretManagerSecret() {
  const secretName = getSecretName(tenantId, environment);
  const secretPath = `projects/${projectId}/secrets/${secretName}`;

  try {
    await secretClient.deleteSecret({ name: secretPath });
    console.log(`[Secret Manager] Secret removido: ${secretName}`);
  } catch (error) {
    if (error && error.code === 5) {
      console.log(`[Secret Manager] Secret nao encontrado: ${secretName}`);
      return;
    }

    throw error;
  }
}

(async () => {
  try {
    console.log(`Iniciando exclusao de credenciais para tenant=${tenantId}, env=${environment}`);
    await deleteFirestoreCredentialsDoc();
    await deleteSecretManagerSecret();
    console.log('Concluido: credenciais removidas com sucesso.');
    process.exit(0);
  } catch (error) {
    console.error('Falha ao excluir credenciais:', error.message || error);
    process.exit(1);
  }
})();
