#!/usr/bin/env node

const admin = require('firebase-admin');
const readline = require('readline');

// Inicializar Firebase Admin (usa GOOGLE_APPLICATION_CREDENTIALS)
const serviceAccount = require('../account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'integrador-xml'
});

const auth = admin.auth();
const db = admin.firestore();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function main() {
  try {
    console.log('🔍 Deletar Usuário por Email\n');
    
    // Tentar pegar email do argumento ou stdin
    let email = process.argv[2];
    
    if (!email) {
      email = await question('Email do usuário a deletar: ').then(e => e.trim());
    }
    
    if (!email) {
      console.log('❌ Email não fornecido');
      process.exit(1);
    }

    console.log(`\n🔎 Procurando usuário com email: ${email}...`);
    
    // Buscar usuário por email
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(email);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        console.log(`❌ Usuário com email "${email}" não encontrado no Firebase Authentication`);
        process.exit(1);
      }
      throw error;
    }

    console.log(`✅ Usuário encontrado: ${userRecord.uid} (${userRecord.email})`);

    // Confirmar deleção (a menos que --force seja passado)
    const force = process.argv.includes('--force');
    if (!force) {
      const confirm = await question(`\n⚠️  Tem certeza que quer deletar este usuário? (sim/não): `).then(a => a.toLowerCase());
      
      if (confirm !== 'sim' && confirm !== 's') {
        console.log('❌ Operação cancelada');
        process.exit(0);
      }
    } else {
      console.log('⏭️  Deletando automaticamente (flag --force)');
    }

    // Deletar do Firebase Auth
    await auth.deleteUser(userRecord.uid);
    console.log(`✅ Usuário deletado do Firebase Authentication: ${userRecord.uid}`);

    // Também deletar do Firestore se existir
    try {
      await db.collection('users').doc(userRecord.uid).delete();
      console.log(`✅ Usuário removido do Firestore também`);
    } catch (error) {
      console.log(`⚠️  Não foi possível deletar de Firestore (pode já estar deletado): ${error.message}`);
    }

    console.log('\n✅ Deleção concluída com sucesso!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

main();
