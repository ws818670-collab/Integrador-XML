/**
 * Script para corrigir custom claims de usuários existentes
 * Adiciona o claim 'role' baseado no perfil do Firestore
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const auth = admin.auth();

async function fixUserClaims() {
  console.log('🔧 Corrigindo custom claims dos usuários...\n');

  try {
    // Buscar todos os usuários do Firestore
    const usersSnapshot = await db.collection('users').get();
    
    let updated = 0;
    let errors = 0;

    for (const userDoc of usersSnapshot.docs) {
      const userId = userDoc.id;
      const userData = userDoc.data();
      const role = userData.role || 'user';

      try {
        // Verificar claim atual
        const userRecord = await auth.getUser(userId);
        const currentRole = userRecord.customClaims?.role;

        if (currentRole === role) {
          console.log(`✅ ${userData.name} (${userData.email}) - Role já está correto: ${role}`);
          continue;
        }

        // Definir custom claim
        await auth.setCustomUserClaims(userId, { role });
        updated++;
        console.log(`🔄 ${userData.name} (${userData.email}) - Claim atualizado para: ${role}`);

        // Atualizar groupIds se não existir
        if (!userData.groupIds) {
          await db.collection('users').doc(userId).update({
            groupIds: [],
            updatedAt: admin.firestore.Timestamp.now()
          });
          console.log(`   ↳ Campo 'groupIds' adicionado`);
        }

      } catch (error) {
        errors++;
        console.error(`❌ Erro ao atualizar ${userData.email}:`, error.message);
      }
    }

    console.log(`\n📊 Resumo:`);
    console.log(`   - Usuários atualizados: ${updated}`);
    console.log(`   - Usuários já corretos: ${usersSnapshot.size - updated - errors}`);
    console.log(`   - Erros: ${errors}`);
    console.log(`\n✅ Processo concluído!`);
    console.log(`\n⚠️ IMPORTANTE: Usuários precisam fazer LOGOUT e LOGIN novamente para aplicar as mudanças.`);

  } catch (error) {
    console.error('❌ Erro fatal:', error);
  } finally {
    process.exit(0);
  }
}

fixUserClaims();
