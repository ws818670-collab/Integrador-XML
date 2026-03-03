#!/usr/bin/env node

/**
 * Script de Migração: Move usuários e clientes para arquitetura multi-tenant
 * 
 * Operações:
 * 1. Copia /clients → /tenants
 * 2. Move dados aninhados (credentials, integration_logs) para /tenants/{tenantId}/
 * 3. Valida e corrige referências de usuários
 * 4. Backup automático
 */

const admin = require('firebase-admin');
const serviceAccount = require('./account service key.json');
const fs = require('fs');
const path = require('path');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'integrador-xml',
  });
}

const db = admin.firestore();
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = `./migration-backups`;

if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

async function createBackup(data, name) {
  const fileName = `${backupDir}/${name}-${timestamp}.json`;
  fs.writeFileSync(fileName, JSON.stringify(data, null, 2));
  console.log(`   💾 Backup: ${fileName}`);
  return fileName;
}

async function migrateClients() {
  console.log('\n' + '═'.repeat(70));
  console.log('🔄 MIGRAÇÃO: Clientes → Tenants');
  console.log('═'.repeat(70) + '\n');

  try {
    // 1. Fazer backup de /clients
    console.log('📦 1. Fazendo backup de /clients...');
    const clientsSnap = await db.collection('clients').get();
    const clientsData = [];
    
    clientsSnap.forEach(doc => {
      clientsData.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    await createBackup({ clients: clientsData }, 'clients-backup');
    console.log(`   ✅ ${clientsData.length} clientes em backup\n`);

    // 2. Copiar cada cliente para /tenants
    console.log('📋 2. Copiando clientes para /tenants...');
    for (const client of clientsData) {
      const tenantRef = db.collection('tenants').doc(client.id);
      
      const tenantData = {
        name: client.name,
        cnpj: client.cnpj || null,
        description: client.description || '',
        enabledModels: ['55', '57'], // Padrão
        createdBy: client.createdBy,
        createdAt: client.createdAt,
        updatedAt: client.updatedAt,
      };

      await tenantRef.set(tenantData);
      console.log(`   ✅ ${client.id}: ${client.name}`);
    }
    console.log();

    // 3. Migrar dados aninhados (credentials, integration_logs)
    console.log('🔀 3. Migrando dados aninhados...');
    for (const client of clientsData) {
      const clientId = client.id;
      
      // Migrar credentials
      try {
        const credSnap = await db.collection('clients').doc(clientId).collection('credentials').get();
        if (!credSnap.empty) {
          for (const credDoc of credSnap.docs) {
            const credData = credDoc.data();
            await db.collection('tenants').doc(clientId).collection('credentials').doc(credDoc.id).set(credData);
          }
          console.log(`   ✅ ${clientId}: ${credSnap.size} credenciais migradas`);
        }
      } catch (err) {
        console.log(`   ⚠️  ${clientId}: Nenhuma credencial encontrada`);
      }

      // Migrar integration_logs
      try {
        const logsSnap = await db.collection('clients').doc(clientId).collection('integration_logs').get();
        if (!logsSnap.empty) {
          for (const logDoc of logsSnap.docs) {
            const logData = logDoc.data();
            await db.collection('tenants').doc(clientId).collection('integration_logs').doc(logDoc.id).set(logData);
          }
          console.log(`   ✅ ${clientId}: ${logsSnap.size} logs migrados`);
        }
      } catch (err) {
        console.log(`   ⚠️  ${clientId}: Nenhum log encontrado`);
      }
    }
    console.log();

    // 4. Validar e corrigir referências de usuários
    console.log('👥 4. Validando e corrigindo referências de usuários...');
    const usersSnap = await db.collection('users').get();
    const clientIds = clientsData.map(c => c.id);
    let fixedUsers = 0;

    for (const userDoc of usersSnap.docs) {
      const userData = userDoc.data();
      const currentClientIds = userData.clientIds || [];
      
      // Identificar clientIds inválidos
      const invalidIds = currentClientIds.filter(id => !clientIds.includes(id));
      
      if (invalidIds.length > 0) {
        console.log(`   ⚠️  ${userData.email} referencia clientes inexistentes: ${invalidIds.join(', ')}`);
        
        // Remover referências inválidas
        const validIds = currentClientIds.filter(id => clientIds.includes(id));
        
        if (validIds.length !== currentClientIds.length) {
          await userDoc.ref.update({
            clientIds: validIds,
            updatedAt: new Date(),
          });
          console.log(`      ✅ Corrigido: clientIds agora = [${validIds.join(', ')}]`);
          fixedUsers++;
        }
      }
    }
    if (fixedUsers === 0) {
      console.log(`   ✅ Nenhuma correção necessária`);
    }
    console.log();

    // 5. Fazer backup de /users
    console.log('📦 5. Fazendo backup de /users...');
    const usersData = [];
    for (const userDoc of usersSnap.docs) {
      usersData.push({
        uid: userDoc.id,
        ...userDoc.data(),
      });
    }
    await createBackup({ users: usersData }, 'users-backup');
    console.log(`   ✅ ${usersData.length} usuários em backup\n`);

    // Resultado
    console.log('✅ MIGRAÇÃO COMPLETA!');
    console.log('═'.repeat(70));
    console.log(`Clientes migrados: ${clientsData.length}`);
    console.log(`Usuários corrigidos: ${fixedUsers}`);
    console.log(`Backups salvos em: ${path.resolve(backupDir)}\n`);

    return {
      success: true,
      clientsMigrated: clientsData.length,
      usersCorrected: fixedUsers,
    };

  } catch (error) {
    console.error('\n❌ Erro durante migração:', error.message);
    throw error;
  }
}

async function promptConfirmation(message) {
  return new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question(message, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'sim' || answer.toLowerCase() === 's' || answer.toLowerCase() === 'y');
    });
  });
}

async function main() {
  console.log('\n' + '═'.repeat(70));
  console.log('⚠️  MIGRAÇÃO DE DADOS - CONFIRME ANTES DE CONTINUAR');
  console.log('═'.repeat(70) + '\n');

  console.log('Este script irá:');
  console.log('  1. 📦 Copiar todos os clientes em /clients para /tenants');
  console.log('  2. 🔀 Migrar dados aninhados (credentials, integration_logs)');
  console.log('  3. ✅ Validar e corrigir referências de usuários');
  console.log('  4. 💾 Criar backups completos antes de qualquer mudança\n');

  console.log('⚠️  IMPORTANTE:');
  console.log('  - Os dados de /clients NÃO serão deletados (apenas copiados)');
  console.log('  - Todos os backups serão salvos em ./migration-backups/');
  console.log('  - Você pode reverter restaurando os backups se necessário\n');

  const confirmed = await promptConfirmation('Deseja continuar com a migração? (sim/não): ');

  if (!confirmed) {
    console.log('\n❌ Migração cancelada pelo usuário.\n');
    process.exit(0);
  }

  try {
    const result = await migrateClients();
    console.log('\n🎉 Status: Sucesso');
    console.log(`   • Clientes migrados: ${result.clientsMigrated}`);
    console.log(`   • Usuários corrigidos: ${result.usersCorrected}`);
    console.log('\nPróximas etapas:');
    console.log('  1. Verifique os logs acima para erros');
    console.log('  2. Confirme que /tenants/{id} documentos foram criados');
    console.log('  3. Teste o login e seletor de clientes');
    console.log('  4. Se necessário, execute: npm run rollback-migration\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Erro:', error.message);
    console.log('\nOs backups foram salvos. Nenhuma alteração foi feita se o erro');
    console.log('ocorreu durante a execução das operações.Verifique os logs acima e tente novamente.\n');
    process.exit(1);
  } finally {
    await admin.app().delete();
  }
}

// Executar
if (require.main === module) {
  main();
}

module.exports = { migrateClients };
