#!/usr/bin/env node
/**
 * Script para atualizar o nome do usuário no Firestore
 * Uso: node fix-user-name.js [email] [nome]
 * 
 * Exemplo:
 * node fix-user-name.js william.wfs.santos@hotmail.com "William Santos"
 */

const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Detectar arquivo de credenciais
const possiblePaths = [
  './account service key.json',
  '../account service key.json',
  './functions/account service key.json',
  path.join(__dirname, 'account service key.json'),
];

let serviceAccountPath = null;
for (const p of possiblePaths) {
  if (fs.existsSync(p)) {
    serviceAccountPath = p;
    break;
  }
}

if (!serviceAccountPath) {
  console.error('❌ Arquivo "account service key.json" não encontrado!');
  process.exit(1);
}

const serviceAccount = require(path.resolve(serviceAccountPath));

// Inicializar Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.project_id,
});

const auth = admin.auth();
const db = admin.firestore();

async function updateUserName(email, name) {
  try {
    console.log(`\n🔍 Buscando usuário: ${email}`);
    
    // 1. Buscar usuário por email
    const user = await auth.getUserByEmail(email);
    console.log(`✓ Usuário encontrado: ${user.uid}`);

    // 2. Atualizar documento no Firestore
    const userRef = db.collection('users').doc(user.uid);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      console.error('❌ Documento do usuário não existe no Firestore!');
      console.log('   Criando documento...');
      
      await userRef.set({
        uid: user.uid,
        email: user.email,
        name: name,
        role: 'admin', // Assumindo admin, ajuste se necessário
        groupIds: [],
        clientIds: [],
        createdAt: admin.firestore.Timestamp.now(),
        updatedAt: admin.firestore.Timestamp.now(),
      });
      console.log('✓ Documento criado');
    } else {
      await userRef.update({
        name: name,
        updatedAt: admin.firestore.Timestamp.now(),
      });
      console.log('✓ Nome atualizado');
    }

    // 3. Atualizar displayName no Auth
    await auth.updateUser(user.uid, {
      displayName: name,
    });
    console.log('✓ DisplayName atualizado no Auth');

    console.log(`\n✅ Usuário atualizado com sucesso!`);
    console.log(`   Email: ${email}`);
    console.log(`   Nome: ${name}`);
    console.log(`   UID: ${user.uid}`);

  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

// Executar
const email = process.argv[2];
const name = process.argv[3];

if (!email || !name) {
  console.error('❌ Uso: node fix-user-name.js [email] [nome]');
  console.error('   Exemplo: node fix-user-name.js william.wfs.santos@hotmail.com "William Santos"');
  process.exit(1);
}

updateUserName(email, name)
  .then(() => {
    console.log('\n👋 Faça logout e login novamente para ver as mudanças!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Erro fatal:', error);
    process.exit(1);
  });
