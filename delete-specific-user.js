const admin = require('firebase-admin');

// Inicializar Firebase Admin
const serviceAccount = require('./account service key.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://integrador-xml.firebaseio.com'
});

async function deleteSpecificUser() {
  try {
    const email = 'cintya.melo@jdmsconsulting.com.br';
    
    console.log(`🗑️  Deletando usuário: ${email}`);
    
    // Buscar o UID pelo email
    const user = await admin.auth().getUserByEmail(email);
    console.log(`   UID encontrado: ${user.uid}`);
    
    // Deletar do Firebase Auth
    await admin.auth().deleteUser(user.uid);
    console.log(`✅ Usuário deletado com sucesso!`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

deleteSpecificUser();
