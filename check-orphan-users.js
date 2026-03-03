#!/usr/bin/env node

/**
 * Script para Listar e Limpar Usuários Órfãos
 * 
 * Verifica usuários em Firebase Auth que não têm perfil em Firestore
 * e oferece opção de deletá-los ou recriá-los
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');
const readline = require('readline');

// Inicializar Firebase
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-fiscal.firebaseio.com'
});

const auth = admin.auth();
const db = admin.firestore();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => {
    rl.question(query, resolve);
  });
}

async function listUsers() {
  console.log('\n📋 Listando usuários em Firebase Authentication...\n');

  try {
    const userRecords = [];
    let pageToken;

    // Obter todos os usuários
    do {
      const result = await auth.listUsers(1000, pageToken);
      userRecords.push(...result.users);
      pageToken = result.pageToken;
    } while (pageToken);

    console.log(`✅ Total de usuários em Firebase Auth: ${userRecords.length}\n`);

    // Obter usuários em Firestore
    const firestoreUsers = await db.collection('users').get();
    const firestoreEmails = new Map();
    firestoreUsers.docs.forEach(doc => {
      firestoreEmails.set(doc.data().email, doc.id);
    });

    console.log(`✅ Total de usuários em Firestore: ${firestoreEmails.size}\n`);

    // Encontrar órfãos
    const orphans = [];
    const orphanEmails = [];

    console.log('🔍 Procurando usuários órfãos...\n');

    for (const user of userRecords) {
      if (!firestoreEmails.has(user.email)) {
        orphans.push(user);
        orphanEmails.push(user.email);
        console.log(`  ⚠️  ${user.uid} → ${user.email}`);
      }
    }

    if (orphans.length === 0) {
      console.log('  ✅ Nenhum usuário órfão encontrado!\n');
      rl.close();
      return;
    }

    console.log(`\n❌ Total de usuários órfãos: ${orphans.length}\n`);

    // Perguntar o que fazer
    const action = await question('O que deseja fazer?\n1. Deletar órfãos\n2. Recriar perfis\n3. Sair\n\nOpção (1/2/3): ');

    if (action === '1') {
      // Deletar órfãos
      console.log('\n🗑️  Deletando usuários órfãos...\n');
      for (const orphan of orphans) {
        try {
          await auth.deleteUser(orphan.uid);
          console.log(`  ✅ Deletado: ${orphan.email}`);
        } catch (error) {
          console.error(`  ❌ Erro ao deletar ${orphan.email}:`, error.message);
        }
      }
      console.log('\n✅ Limpeza concluída!\n');
    } else if (action === '2') {
      // Recriar perfis
      console.log('\n📝 Recriando perfis em Firestore...\n');
      for (const orphan of orphans) {
        try {
          await db.collection('users').doc(orphan.uid).set({
            email: orphan.email,
            name: orphan.displayName || orphan.email.split('@')[0],
            role: 'user',
            clientIds: [],
            createdAt: admin.firestore.Timestamp.now(),
            updatedAt: admin.firestore.Timestamp.now()
          });
          console.log(`  ✅ Perfil criado: ${orphan.email}`);
        } catch (error) {
          console.error(`  ❌ Erro ao criar perfil para ${orphan.email}:`, error.message);
        }
      }
      console.log('\n✅ Perfis recriados!\n');
    } else {
      console.log('\n👋 Saindo...\n');
    }

    rl.close();
  } catch (error) {
    console.error('❌ Erro ao listar usuários:', error);
    rl.close();
    process.exit(1);
  }
}

// Executar
listUsers();
