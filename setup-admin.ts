/**
 * Script para inicializar o usuário admin
 * Arquivo: setup-admin.ts
 * 
 * Execute com: firebase emulators:start (em outro terminal) e depois
 * npx ts-node setup-admin.ts
 */

import admin from 'firebase-admin';
import path from 'path';

// Caminho para a chave de serviço
const serviceAccountPath = path.join(__dirname, '../account service key.json');

// Inicializar Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath) as admin.ServiceAccount),
  databaseURL: 'https://integrador-xml.firebaseio.com',
});

const auth = admin.auth();
const db = admin.firestore();

async function setupAdmin() {
  const adminEmail = 'william.wfs.santos@hotmail.com';
  const adminPassword = 'Will@1710';
  const adminName = 'William';

  console.log('🔐 Iniciando setup de admin...\n');

  try {
    // Tentar criar o usuário
    console.log(`📝 Criando usuário: ${adminEmail}`);
    let userRecord;

    try {
      userRecord = await auth.getUserByEmail(adminEmail);
      console.log(`⚠️  Usuário já existe. UID: ${userRecord.uid}`);
    } catch (error) {
      // Usuário não existe, criar novo
      userRecord = await auth.createUser({
        email: adminEmail,
        password: adminPassword,
        displayName: adminName,
        emailVerified: true,
      });
      console.log(`✅ Usuário criado com sucesso. UID: ${userRecord.uid}`);
    }

    // Criar/atualizar perfil no Firestore
    console.log(`📋 Criando perfil no Firestore...`);
    await db.collection('users').doc(userRecord.uid).set(
      {
        email: adminEmail,
        name: adminName,
        role: 'admin',
        clientIds: [],
        createdAt: admin.firestore.Timestamp.now(),
        updatedAt: admin.firestore.Timestamp.now(),
      },
      { merge: true }
    );
    console.log(`✅ Perfil criado/atualizado com sucesso`);

    // Definir claims customizados
    console.log(`🔑 Definindo claims customizados...`);
    await auth.setCustomUserClaims(userRecord.uid, {
      role: 'admin',
      isAdmin: true,
    });
    console.log(`✅ Claims definidos com sucesso`);

    console.log(`
╔════════════════════════════════════════════════════════╗
║           ✅ ADMIN CRIADO COM SUCESSO                  ║
╠════════════════════════════════════════════════════════╣
║ Nome:     ${adminName.padEnd(46)} ║
║ Email:    ${adminEmail.padEnd(46)} ║
║ Senha:    ${adminPassword.padEnd(46)} ║
║ Role:     admin                                        ║
║ UID:      ${userRecord.uid.padEnd(46)} ║
╚════════════════════════════════════════════════════════╝
    `);

    console.log('📝 Credenciais de teste:');
    console.log(`   Email: ${adminEmail}`);
    console.log(`   Senha: ${adminPassword}\n`);

    console.log('✨ Você pode fazer login no sistema!');
  } catch (error) {
    console.error('❌ Erro ao criar admin:', error);
    process.exit(1);
  } finally {
    await admin.app().delete();
    process.exit(0);
  }
}

setupAdmin();
