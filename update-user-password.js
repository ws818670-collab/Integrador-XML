#!/usr/bin/env node
/**
 * Script para atualizar senha de usuário no Firebase
 * Uso: node update-user-password.js [email] [nova_senha]
 * 
 * Exemplo:
 * node update-user-password.js william.wfs.santos@hotmail.com "Will@1710"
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

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('❌ Uso: node update-user-password.js <email> <nova_senha>');
  console.error('   Exemplo: node update-user-password.js user@example.com "SenhaForte123!"');
  process.exit(1);
}

const email = args[0];
const newPassword = args[1];

if (!email || !newPassword) {
  console.error('❌ Email e senha são obrigatórios');
  process.exit(1);
}

(async () => {
  try {
    console.log(`🔍 Procurando usuário: ${email}...`);
    
    // Buscar usuário por email
    const user = await admin.auth().getUserByEmail(email);
    const uid = user.uid;
    
    console.log(`✓ Usuário encontrado: ${uid}`);
    console.log(`📧 Email: ${email}`);
    
    // Atualizar senha
    console.log(`🔄 Atualizando senha...`);
    await admin.auth().updateUser(uid, {
      password: newPassword,
    });
    
    console.log(`✅ SUCESSO!`);
    console.log(`\n📋 Credenciais atualizadas:`);
    console.log(`   Email: ${email}`);
    console.log(`   Senha: ${newPassword}`);
    console.log(`   UID: ${uid}`);
    
    process.exit(0);
  } catch (error) {
    console.error(`❌ Erro ao atualizar senha: ${error.message}`);
    if (error.code === 'auth/user-not-found') {
      console.error('   → Usuário não encontrado no Firebase');
    } else if (error.code === 'auth/weak-password') {
      console.error('   → Senha muito fraca (mínimo 6 caracteres)');
    }
    process.exit(1);
  }
})();
