#!/usr/bin/env node

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Inicializar Firebase Admin
const serviceAccountPath = path.join(__dirname, 'account service key.json');

if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ Arquivo "account service key.json" não encontrado');
  console.log('📝 Baixe de: Firebase Console → Project Settings → Service Accounts → Generate New Private Key');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const auth = admin.auth();

async function setupAdminUser() {
  const email = 'william.wfs.santos@hotmail.com';
  const password = 'Will@1710';

  try {
    console.log(`\n📝 Configurando usuário admin: ${email}\n`);

    // 1. Verificar se o usuário existe no Auth
    let uid;
    try {
      const user = await auth.getUserByEmail(email);
      uid = user.uid;
      console.log(`✅ Usuário já existe no Firebase Auth (UID: ${uid})`);
      
      // Atualizar a senha
      console.log(`🔄 Atualizando senha...`);
      await auth.updateUser(uid, { password });
      console.log(`✅ Senha atualizada`);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        console.log(`➕ Criando novo usuário no Firebase Auth...`);
        const newUser = await auth.createUser({
          email,
          password,
          displayName: 'Admin User',
        });
        uid = newUser.uid;
        console.log(`✅ Usuário criado (UID: ${uid})`);
      } else {
        throw error;
      }
    }

    // 2. Criar/atualizar documento no Firestore com role 'admin'
    console.log(`📝 Atualizando perfil no Firestore...`);
    await db.collection('users').doc(uid).set(
      {
        email,
        name: 'Admin User',
        role: 'admin',
        clientIds: [],
        updatedAt: admin.firestore.Timestamp.now(),
      },
      { merge: true }
    );
    console.log(`✅ Perfil admin salvo no Firestore`);

    // 3. Verificar resultado
    const doc = await db.collection('users').doc(uid).get();
    console.log(`\n✅ USUÁRIO ADMIN CONFIGURADO COM SUCESSO:\n`);
    console.log(JSON.stringify(doc.data(), null, 2));
    console.log(`\n🔓 Credenciais:`);
    console.log(`   Email: ${email}`);
    console.log(`   Senha: ${password}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao configurar usuário admin:', error);
    process.exit(1);
  }
}

setupAdminUser();
