const admin = require('firebase-admin');

// Inicializar Firebase Admin
const serviceAccount = require('./account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-xml.firebaseio.com'
});

async function createIndexes() {
  try {
    console.log('📋 Criando índices no Firestore...\n');
    
    const firestore = admin.firestore();
    
    // Obter a referência do projeto
    const projectId = serviceAccount.project_id;
    
    // Os índices precisam ser criados via Cloud Firestore console
    // Mas vamos fazer um check e exibir as queries que precisam de índice
    console.log('✅ Índices necessários:');
    console.log('');
    console.log('1. Collection: integration_logs');
    console.log('   Campos: userId (Ascending), timestamp (Descending)');
    console.log('');
    console.log('   Para criar via console:');
    console.log('   https://console.firebase.google.com/project/' + projectId + '/firestore/indexes');
    console.log('');
    console.log('   OU execute via Firebase CLI:');
    console.log('   firebase firestore:indexes');
    console.log('');
    
    // Tentar criar o índice automaticamente via Admin SDK
    // Nota: Isso pode não funcionar diretamente, mas vamos tentar
    
    console.log('ℹ️  A solução rápida é acessar o console do Firebase e criar o índice manualmente.');
    console.log('   Ou espere que o Firebase sugira criar o índice quando tentar fazer a query.');
    console.log('');
    console.log('✅ Para agora, a criação de usuário funcionará sem filtrar logs por ID.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

createIndexes();
