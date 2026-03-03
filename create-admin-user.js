#!/usr/bin/env node
/**
 * Script para criar usuário admin no Firebase
 * Uso: node create-admin-user.js [email] [senha]
 * 
 * Exemplo:
 * node create-admin-user.js william.wfs.santos@hotmail.com senha123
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
  path.join(__dirname, '..', 'account service key.json'),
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
  console.error('   Procurou em:', possiblePaths);
  process.exit(1);
}

console.log(`✓ Arquivo encontrado: ${serviceAccountPath}`);

const serviceAccount = require(path.resolve(serviceAccountPath));

// Inicializar Firebase Admin SDK
try {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: serviceAccount.project_id,
  });
  console.log('✓ Firebase Admin SDK inicializado');
} catch (error) {
  console.error('❌ Erro ao inicializar Firebase:', error.message);
  process.exit(1);
}

const auth = admin.auth();
const db = admin.firestore();

/**
 * Criar ou atualizar usuário admin
 */
async function createAdminUser(email, password) {
  try {
    console.log(`\n📝 Criando usuário admin: ${email}`);

    // 1. Verificar se usuário já existe
    let user;
    try {
      user = await auth.getUserByEmail(email);
      console.log(`ℹ️  Usuário já existe com UID: ${user.uid}`);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        // Criar novo usuário
        user = await auth.createUser({
          email,
          password,
          displayName: 'Administrator',
          emailVerified: true,
        });
        console.log(`✓ Usuário criado com UID: ${user.uid}`);
      } else {
        throw error;
      }
    }

    // 2. Definir claims de admin
    await auth.setCustomUserClaims(user.uid, {
      role: 'admin',
      isAdmin: true,
    });
    console.log(`✓ Claims de admin definidas`);

    // 3. Criar documento do usuário no Firestore
    const userRef = db.collection('users').doc(user.uid);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      await userRef.set({
        uid: user.uid,
        email,
        name: 'Administrator',
        role: 'admin',
        createdAt: admin.firestore.Timestamp.now(),
        lastLoginAt: null,
        clientIds: [],
        groupIds: [],
      });
      console.log(`✓ Documento do usuário criado no Firestore`);
    } else {
      await userRef.update({
        role: 'admin',
        name: 'Administrator',
      });
      console.log(`✓ Documento do usuário atualizado`);
    }

    // 4. Criar documento de perfil no Firestore
    const profileRef = db.collection('user_profiles').doc(user.uid);
    const profileDoc = await profileRef.get();

    if (!profileDoc.exists) {
      await profileRef.set({
        uid: user.uid,
        email,
        name: 'Administrator',
        role: 'admin',
        createdAt: admin.firestore.Timestamp.now(),
        clientIds: [],
        groupIds: [],
      });
      console.log(`✓ Perfil criado no Firestore`);
    } else {
      await profileRef.update({
        role: 'admin',
        name: 'Administrator',
      });
      console.log(`✓ Perfil atualizado`);
    }

    console.log(`\n✅ SUCESSO!`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`Email: ${email}`);
    console.log(`Senha: ${password}`);
    console.log(`UID: ${user.uid}`);
    console.log(`Papel: ADMIN`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`\nVocê pode acessar em: https://integrador-xml.web.app`);

  } catch (error) {
    console.error(`\n❌ Erro ao criar usuário:`, error.message);
    if (error.code === 'auth/email-already-exists') {
      console.error(`\n📝 O email já está registrado.`);
      console.error(`   Solução: Use outro email ou delete este usuário na Console do Firebase`);
    } else if (error.code === 'auth/weak-password') {
      console.error(`\n🔐 Senha fraca. Use: senha com 6+ caracteres`);
    }
    process.exit(1);
  } finally {
    // Fechar conexão
    admin.app().delete();
  }
}

// Obter email e senha dos argumentos ou usar padrão
const args = process.argv.slice(2);
const email = args[0] || 'william.wfs.santos@hotmail.com';
const password = args[1] || 'Admin@2026!';

if (!email.includes('@')) {
  console.error('❌ Email inválido. Exemplo: user@example.com');
  process.exit(1);
}

if (password.length < 6) {
  console.error('❌ Senha deve ter mínimo 6 caracteres');
  process.exit(1);
}

console.log(`
🚀 Script de Criação de Usuário Admin
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

createAdminUser(email, password);
