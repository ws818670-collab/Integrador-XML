#!/usr/bin/env node

/**
 * Script: Associar Usuários aos Tenants (Automático)
 * 
 * Realiza associações automáticas:
 * - Admin: Acesso a TODOS os tenants
 * - Outros usuários: Sem mudanças (você pode editar abaixo)
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'integrador-xml',
  });
}

const db = admin.firestore();

async function autoLinkUsers() {
  try {
    console.log('\n' + '═'.repeat(70));
    console.log('🔗 AUTO-ASSOCIAR: Usuários aos Tenants');
    console.log('═'.repeat(70) + '\n');

    // Carregar usuários
    console.log('📋 1. Carregando usuários...');
    const usersSnap = await db.collection('users').get();
    const users = [];
    
    usersSnap.forEach(doc => {
      users.push({
        uid: doc.id,
        ...doc.data(),
      });
    });
    
    console.log(`   ✅ ${users.length} usuários encontrados\n`);

    // Carregar tenants
    console.log('📋 2. Carregando tenants...');
    const tenantsSnap = await db.collection('tenants').get();
    const tenantIds = [];
    
    tenantsSnap.forEach(doc => {
      tenantIds.push(doc.id);
      console.log(`   • ${doc.id}: ${doc.data().name}`);
    });
    
    console.log(`   ✅ ${tenantIds.length} tenants encontrados\n`);

    if (tenantIds.length === 0) {
      console.log('❌ Nenhum tenant disponível.\n');
      process.exit(1);
    }

    // Associar usuários
    console.log('🔗 3. Associando usuários aos tenants...\n');
    
    for (const user of users) {
      const oldClientIds = user.clientIds || [];
      
      if (user.role === 'admin') {
        // Admin: associar a TODOS os tenants
        await db.collection('users').doc(user.uid).update({
          clientIds: tenantIds,
          updatedAt: new Date(),
        });
        console.log(`   ✅ ${user.email} (ADMIN)`);
        console.log(`      Tenants: ${tenantIds.join(', ')}`);
      } else {
        // Usuários comuns: Opção 1 - Sem mudanças (para não quebrar acesso específico)
        console.log(`   ⚠️  ${user.email} (USER)`);
        console.log(`      Tenants atuais: ${oldClientIds.length > 0 ? oldClientIds.join(', ') : 'Nenhum'}`);
        console.log(`      → Sem mudanças (edite o script para vincular)`);
      }
    }

    console.log('\n✅ AUTO-ASSOCIAÇÃO COMPLETA');
    console.log('═'.repeat(70));
    console.log('\n📝 Resumo:');
    console.log(`   • Admin(s): Vinculado(s) a TODOS os ${tenantIds.length} tenant(s)`);
    console.log(`   • Usuários: Mantidos como estão (nenhum tenant)`);
    console.log('\n💡 Para vincular usuários comuns, edite este script ou use:');
    console.log('   node link-users-to-tenants.js (interativo)\n');

  } catch (error) {
    console.error('\n❌ Erro:', error.message);
    process.exit(1);
  } finally {
    await admin.app().delete();
  }
}

// Executar
if (require.main === module) {
  autoLinkUsers();
}

module.exports = { autoLinkUsers };
