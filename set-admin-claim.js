/**
 * Script para definir custom claim 'admin' em um usuário
 * 
 * Uso: node set-admin-claim.js <email-do-usuario>
 */

const admin = require('firebase-admin');

// Inicializar Firebase Admin com service account
const serviceAccount = require('./account service key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.project_id
});

async function setAdminClaim(email) {
  try {
    console.log(`🔍 Buscando usuário: ${email}`);
    
    // Buscar usuário por email
    const user = await admin.auth().getUserByEmail(email);
    console.log(`✅ Usuário encontrado: ${user.uid}`);
    
    // Definir custom claim
    await admin.auth().setCustomUserClaims(user.uid, {
      admin: true,
      role: 'admin'
    });
    console.log(`✅ Custom claim 'admin' definido para ${email}`);
    
    // Atualizar também na collection users
    const db = admin.firestore();
    await db.collection('users').doc(user.uid).set({
      email: user.email,
      displayName: user.displayName || email.split('@')[0],
      role: 'admin',
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    console.log(`✅ Documento 'users/${user.uid}' atualizado com role: admin`);
    
    // Verificar
    const updatedUser = await admin.auth().getUser(user.uid);
    console.log('📋 Custom claims atualizados:', updatedUser.customClaims);
    
    console.log('\n✅ SUCESSO! O usuário agora é admin.');
    console.log('⚠️  IMPORTANTE: O usuário precisa fazer logout e login novamente para os claims serem atualizados no token.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

// Obter email do argumento
const email = process.argv[2];

if (!email) {
  console.error('❌ Erro: Email não fornecido');
  console.log('\nUso: node set-admin-claim.js <email-do-usuario>');
  console.log('Exemplo: node set-admin-claim.js usuario@exemplo.com');
  process.exit(1);
}

setAdminClaim(email);
