const admin = require('firebase-admin');
const fs = require('fs');

// Inicializar Firebase Admin
const serviceAccount = require('./account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-xml.firebaseio.com'
});

async function deleteOrphanUsers() {
  console.log('🗑️  DELETANDO USUÁRIOS ÓRFÃOS');
  console.log('═'.repeat(60));
  
  try {
    // Listar todos os usuários em Firebase Auth
    const allAuthUsers = [];
    let pageToken = undefined;
    
    console.log('\n📋 Coletando usuários de Firebase Auth...');
    do {
      const listUsersResult = await admin.auth().listUsers(1000, pageToken);
      allAuthUsers.push(...listUsersResult.users);
      pageToken = listUsersResult.pageToken;
    } while (pageToken);
    
    console.log(`✅ Total em Firebase Auth: ${allAuthUsers.length}`);
    
    // Listar todos em Firestore
    const firestoreUsers = new Set();
    console.log('\n📋 Coletando usuários de Firestore...');
    const snapshot = await admin.firestore().collection('users').get();
    snapshot.forEach(doc => {
      firestoreUsers.add(doc.id);
    });
    console.log(`✅ Total em Firestore: ${snapshot.size}`);
    
    // Encontrar órfãos
    const orphans = allAuthUsers.filter(user => !firestoreUsers.has(user.uid));
    console.log(`\n⚠️  Usuários órfãos encontrados: ${orphans.length}\n`);
    
    if (orphans.length === 0) {
      console.log('✅ Nenhum usuário órfão para deletar!');
      process.exit(0);
    }
    
    // Deletar órfãos
    let deletedCount = 0;
    let errorCount = 0;
    
    for (let i = 0; i < orphans.length; i++) {
      const user = orphans[i];
      const email = user.email || 'undefined';
      
      try {
        await admin.auth().deleteUser(user.uid);
        deletedCount++;
        console.log(`✅ [${i + 1}/${orphans.length}] Deletado: ${email} (UID: ${user.uid})`);
      } catch (error) {
        errorCount++;
        console.log(`❌ [${i + 1}/${orphans.length}] Erro ao deletar ${email}: ${error.message}`);
      }
    }
    
    console.log('\n' + '═'.repeat(60));
    console.log(`\n📊 RESUMO:`);
    console.log(`   ✅ Deletados com sucesso: ${deletedCount}`);
    console.log(`   ❌ Erros: ${errorCount}`);
    console.log(`   📈 Total de órfãos: ${orphans.length}\n`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

// Executar
deleteOrphanUsers();
