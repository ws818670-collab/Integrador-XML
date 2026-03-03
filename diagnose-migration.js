#!/usr/bin/env node

/**
 * Script de Diagnóstico: Analisa dados existentes no Firestore
 * Identifica:
 * - Usuários em /users
 * - Clientes em /clients (estrutura antiga)
 * - Tenants em /tenants (estrutura nova)
 * - Discrepâncias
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

async function diagnose() {
  console.log('\n' + '═'.repeat(70));
  console.log('🔍 DIAGNÓSTICO: Estrutura de Dados Firestore');
  console.log('═'.repeat(70) + '\n');

  try {
    // Listar usuários
    console.log('📋 1. USUÁRIOS (/users)');
    console.log('─'.repeat(70));
    const usersSnap = await db.collection('users').get();
    console.log(`Total: ${usersSnap.size} usuários\n`);
    
    const userData = [];
    usersSnap.forEach((doc) => {
      const data = doc.data();
      userData.push({
        uid: doc.id,
        email: data.email,
        name: data.name,
        role: data.role,
        clientIds: data.clientIds || [],
      });
      console.log(`  • ${data.email}`);
      console.log(`    ├─ UID: ${doc.id}`);
      console.log(`    ├─ Name: ${data.name}`);
      console.log(`    ├─ Role: ${data.role}`);
      console.log(`    └─ ClientIds: [${(data.clientIds || []).join(', ')}]`);
    });

    // Listar clientes (estrutura antiga)
    console.log('\n📋 2. CLIENTES - /clients (ESTRUTURA ANTIGA)');
    console.log('─'.repeat(70));
    const clientsSnap = await db.collection('clients').get();
    console.log(`Total: ${clientsSnap.size} clientes\n`);
    
    const clientData = [];
    const clientIds = new Set();
    clientsSnap.forEach((doc) => {
      const data = doc.data();
      clientData.push({
        id: doc.id,
        name: data.name,
        cnpj: data.cnpj,
        description: data.description,
        createdBy: data.createdBy,
      });
      clientIds.add(doc.id);
      console.log(`  • ${data.name} (ID: ${doc.id})`);
      console.log(`    ├─ CNPJ: ${data.cnpj || 'N/A'}`);
      console.log(`    ├─ Descrição: ${data.description || 'N/A'}`);
      console.log(`    └─ Criado por: ${data.createdBy || 'N/A'}`);
    });

    // Listar tenants (estrutura nova)
    console.log('\n📋 3. TENANTS - /tenants (ESTRUTURA NOVA)');
    console.log('─'.repeat(70));
    const tenantsSnap = await db.collection('tenants').get();
    console.log(`Total: ${tenantsSnap.size} tenants\n`);
    
    const tenantData = [];
    tenantsSnap.forEach((doc) => {
      const data = doc.data();
      tenantData.push({
        id: doc.id,
        name: data.name,
        cnpj: data.cnpj,
        description: data.description,
        createdBy: data.createdBy,
      });
      console.log(`  • ${data.name} (ID: ${doc.id})`);
      console.log(`    ├─ CNPJ: ${data.cnpj || 'N/A'}`);
      console.log(`    ├─ Descrição: ${data.description || 'N/A'}`);
      console.log(`    └─ Criado por: ${data.createdBy || 'N/A'}`);
    });

    // Análise de discrepâncias
    console.log('\n📊 4. ANÁLISE / DISCREPÂNCIAS');
    console.log('─'.repeat(70) + '\n');

    // Clientes que não estão em /tenants
    const clientsNotInTenants = Array.from(clientIds).filter(
      id => !tenantData.some(t => t.id === id)
    );
    
    if (clientsNotInTenants.length > 0) {
      console.log(`⚠️  Clientes em /clients MAS NÃO em /tenants: ${clientsNotInTenants.length}`);
      clientsNotInTenants.forEach(id => {
        const client = clientData.find(c => c.id === id);
        console.log(`   • ${id} - ${client?.name}`);
      });
    } else {
      console.log(`✅ Todos os clientes já estão em /tenants`);
    }

    // Tenants que não estão em /clients
    const tenantsNotInClients = tenantData.filter(
      t => !clientIds.has(t.id)
    );
    
    if (tenantsNotInClients.length > 0) {
      console.log(`\n⚠️  Tenants em /tenants MAS NÃO em /clients: ${tenantsNotInClients.length}`);
      tenantsNotInClients.forEach(t => {
        console.log(`   • ${t.id} - ${t.name}`);
      });
    }

    // Usuários com clientIds que não existem
    console.log(`\n⚠️  Validando referências de usuários...`);
    let invalidRefs = 0;
    userData.forEach(user => {
      user.clientIds.forEach(clientId => {
        if (!clientIds.has(clientId) && !tenantData.some(t => t.id === clientId)) {
          console.log(`   • Usuário ${user.email} referencia cliente inexistente: ${clientId}`);
          invalidRefs++;
        }
      });
    });
    
    if (invalidRefs === 0) {
      console.log(`   ✅ Todas as referências são válidas`);
    }

    // Resumo
    console.log('\n📈 RESUMO');
    console.log('─'.repeat(70));
    console.log(`Usuários: ${usersSnap.size}`);
    console.log(`Clientes (old): ${clientsSnap.size}`);
    console.log(`Tenants (new): ${tenantsSnap.size}`);
    console.log(`Necessidade de migração: ${clientsNotInTenants.length > 0 ? '✅ SIM' : '❌ Não (já migrado)'}\n`);

    // Preparar dado de retorno para migração
    return {
      users: userData,
      clients: clientData,
      tenants: tenantData,
      needsMigration: clientsNotInTenants.length > 0,
      clientsToMigrate: clientsNotInTenants.map(id => clientData.find(c => c.id === id)),
    };

  } catch (error) {
    console.error('\n❌ Erro ao fazer diagnóstico:', error.message);
    throw error;
  } finally {
    await admin.app().delete();
  }
}

// Executar
if (require.main === module) {
  diagnose()
    .then((result) => {
      process.exit(result.needsMigration ? 1 : 0);
    })
    .catch(() => {
      process.exit(1);
    });
}

module.exports = { diagnose };
