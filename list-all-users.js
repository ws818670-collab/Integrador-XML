#!/usr/bin/env node

/**
 * Script para Listar Todos os Usuários
 * Mostra usuários em Firebase Auth e em Firestore
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-fiscal.firebaseio.com'
});

const auth = admin.auth();
const db = admin.firestore();

async function listAllUsers() {
  console.log('\n📋 USUÁRIOS EM FIREBASE AUTH\n');
  console.log('═'.repeat(70));

  try {
    const userRecords = [];
    let pageToken;

    // Obter todos os usuários em Auth
    do {
      const result = await auth.listUsers(1000, pageToken);
      userRecords.push(...result.users);
      pageToken = result.pageToken;
    } while (pageToken);

    console.log(`\n✅ Total em Firebase Auth: ${userRecords.length}\n`);
    
    userRecords.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email}`);
      console.log(`   UID: ${user.uid}`);
      console.log(`   Criado em: ${new Date(user.metadata.creationTime).toLocaleString('pt-BR')}`);
      console.log();
    });

    // Obter usuários em Firestore
    console.log('\n📋 USUÁRIOS EM FIRESTORE (Perfis)\n');
    console.log('═'.repeat(70));

    const firestoreUsers = await db.collection('users').get();
    console.log(`\n✅ Total em Firestore: ${firestoreUsers.size}\n`);

    firestoreUsers.docs.forEach((doc, index) => {
      const data = doc.data();
      console.log(`${index + 1}. ${data.email}`);
      console.log(`   UID: ${doc.id}`);
      console.log(`   Role: ${data.role}`);
      console.log(`   Criado em: ${data.createdAt?.toDate?.()?.toLocaleString('pt-BR') || 'N/A'}`);
      console.log();
    });

    // Encontrar discrepâncias
    console.log('\n⚠️  DISCREPÂNCIAS\n');
    console.log('═'.repeat(70));

    const authEmails = new Set(userRecords.map(u => u.email));
    const firestoreEmails = new Map();
    firestoreUsers.docs.forEach(doc => {
      firestoreEmails.set(doc.data().email, doc.id);
    });

    console.log('\n🔴 Em Firebase Auth MAS NÃO em Firestore (ÓRFÃOS):');
    let orphanCount = 0;
    userRecords.forEach(user => {
      if (!firestoreEmails.has(user.email)) {
        console.log(`   • ${user.email} (UID: ${user.uid})`);
        orphanCount++;
      }
    });
    if (orphanCount === 0) console.log('   ✅ Nenhum');

    console.log('\n🟢 Em Firestore MAS NÃO em Firebase Auth:');
    let extraCount = 0;
    firestoreUsers.docs.forEach(doc => {
      const email = doc.data().email;
      if (!authEmails.has(email)) {
        console.log(`   • ${email} (UID: ${doc.id})`);
        extraCount++;
      }
    });
    if (extraCount === 0) console.log('   ✅ Nenhum');

    console.log('\n═'.repeat(70) + '\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

listAllUsers();
