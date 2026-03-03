#!/usr/bin/env node

/**
 * Script: Associar Usuários aos Tenants
 * 
 * Permite vincular usuários aos tenants para que possam acessá-los
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');
const readline = require('readline');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'integrador-xml',
  });
}

const db = admin.firestore();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(query) {
  return new Promise((resolve) => {
    rl.question(query, resolve);
  });
}

async function selectUser(users) {
  console.log('\n📌 Selecione o usuário:');
  users.forEach((user, idx) => {
    const role = user.role === 'admin' ? '👨‍💼 ADMIN' : '👤 USER';
    console.log(`  ${idx + 1}. ${user.email} ${role}`);
  });

  const choice = await question('\nOpção (número): ');
  const idx = parseInt(choice) - 1;
  
  if (idx >= 0 && idx < users.length) {
    return users[idx];
  }
  
  console.log('❌ Opção inválida');
  return null;
}

async function selectTenants(allTenants, currentClientIds) {
  console.log('\n📌 Selecione os tenants (clientes) a vincular:');
  console.log('   [já está vinculado] com ✅\n');
  
  allTenants.forEach((tenant, idx) => {
    const isLinked = currentClientIds.includes(tenant.id);
    const mark = isLinked ? '✅' : '  ';
    console.log(`  ${idx + 1}. ${tenant.name} (${tenant.id}) ${mark}`);
  });

  const input = await question('\nOpções (números separados por vírgula, Ex: 1,3): ');
  const selected = input.split(',').map(s => {
    const idx = parseInt(s.trim()) - 1;
    return idx >= 0 && idx < allTenants.length ? allTenants[idx].id : null;
  }).filter(id => id !== null);

  return selected;
}

async function linkUserToTenants() {
  try {
    console.log('\n' + '═'.repeat(70));
    console.log('🔗 ASSOCIAR USUÁRIOS AOS TENANTS');
    console.log('═'.repeat(70) + '\n');

    // Carregar usuários
    console.log('📋 Carregando usuários...');
    const usersSnap = await db.collection('users').get();
    const users = [];
    
    usersSnap.forEach(doc => {
      users.push({
        uid: doc.id,
        ...doc.data(),
      });
    });
    
    console.log(`✅ ${users.length} usuários encontrados\n`);

    // Carregar tenants
    console.log('📋 Carregando tenants...');
    const tenantsSnap = await db.collection('tenants').get();
    const tenants = [];
    
    tenantsSnap.forEach(doc => {
      tenants.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    console.log(`✅ ${tenants.length} tenants encontrados\n`);

    if (tenants.length === 0) {
      console.log('❌ Nenhum tenant disponível. Crie tenants primeiro.\n');
      process.exit(1);
    }

    // Loop: selecionar usuários para vincular
    let continuar = true;
    while (continuar) {
      const user = await selectUser(users);
      
      if (!user) {
        continuar = false;
        break;
      }

      const currentClientIds = user.clientIds || [];
      console.log(`\n👤 Usuário: ${user.email}`);
      console.log(`   Tenants atuais: ${currentClientIds.length > 0 ? currentClientIds.join(', ') : 'Nenhum'}`);

      // Se for admin, oferecer vincular a todos automaticamente
      if (user.role === 'admin') {
        const allTenants = allOrSpecific = await question('\nAdmin - Vincular automaticamente a TODOS os tenants? (s/n): ');
        
        if (allTenants.toLowerCase() === 's' || allTenants.toLowerCase() === 'sim') {
          const allTenantIds = tenants.map(t => t.id);
          await db.collection('users').doc(user.uid).update({
            clientIds: allTenantIds,
            updatedAt: new Date(),
          });
          console.log(`✅ Vinculado a ${allTenantIds.length} tenants`);
        } else {
          const selected = await selectTenants(tenants, currentClientIds);
          if (selected.length > 0) {
            await db.collection('users').doc(user.uid).update({
              clientIds: selected,
              updatedAt: new Date(),
            });
            console.log(`✅ Vinculado a ${selected.length} tenant(s)`);
          }
        }
      } else {
        // Usuário comum: permitir selecionar tenants específicos
        const selected = await selectTenants(tenants, currentClientIds);
        if (selected.length > 0) {
          await db.collection('users').doc(user.uid).update({
            clientIds: selected,
            updatedAt: new Date(),
          });
          console.log(`✅ Vinculado a ${selected.length} tenant(s)`);
        } else {
          console.log('⚠️  Nenhum tenant selecionado');
        }
      }

      const next = await question('\nContinuar com outro usuário? (s/n): ');
      continuar = next.toLowerCase() === 's' || next.toLowerCase() === 'sim';
    }

    console.log('\n✅ Conclusão');
    console.log('═'.repeat(70) + '\n');

  } catch (error) {
    console.error('\n❌ Erro:', error.message);
  } finally {
    rl.close();
    await admin.app().delete();
  }
}

// Executar
if (require.main === module) {
  linkUserToTenants();
}

module.exports = { linkUserToTenants };
