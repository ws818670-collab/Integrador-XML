#!/usr/bin/env node

/**
 * Utilitário para criar Tenant via Cloud Function
 * 
 * Uso:
 *   npm run build && firebase functions:shell
 *   // Na shell: createTenant({tenantId: 'jcVd1ZDaYY8d2Y9blum', name: 'Minha Empresa', cnpj: '12.345.678/0001-90'})
 * 
 * OU usando a API Firebase Admin SDK:
 *   node create-tenant-helper.js
 */

const admin = require('firebase-admin');

// Inicializar Firebase Admin SDK
// Certifique-se de que a variável GOOGLE_APPLICATION_CREDENTIALS está configurada
// ou coloque o caminho do arquivo JSON de credenciais
const serviceAccount = require('./account service key.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'integrador-xml',
  });
}

const db = admin.firestore();

/**
 * Criar um novo tenant no Firestore
 */
async function createTenant(input) {
  try {
    const { tenantId, name, cnpj = null, description = '', enabledModels = ['55', '57'] } = input;

    // Validação básica
    if (!tenantId || !name) {
      throw new Error('tenantId e name são obrigatórios');
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(tenantId)) {
      throw new Error('tenantId deve conter apenas letras, números, hífen e underscore');
    }

    // Verificar se tenant já existe
    const existingTenant = await db.collection('tenants').doc(tenantId).get();
    if (existingTenant.exists) {
      throw new Error(`❌ Tenant ${tenantId} já existe`);
    }

    // Criar tenant
    const tenantData = {
      name,
      cnpj,
      description,
      enabledModels,
      createdBy: 'admin-script',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection('tenants').doc(tenantId).set(tenantData);

    console.log(`\n✅ Tenant criado com sucesso!`);
    console.log(`   ID: ${tenantId}`);
    console.log(`   Nome: ${name}`);
    console.log(`   Modelos Habilitados: ${enabledModels.join(', ')}`);

    return {
      success: true,
      message: `✅ Tenant '${name}' criado com sucesso`,
      tenantId,
      data: tenantData,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`\n❌ Erro ao criar tenant: ${errorMessage}`);
    throw error;
  }
}

/**
 * Exemplo: Criar tenant para o usuário
 */
async function createSampleTenant() {
  try {
    console.log('\n📋 Criando tenant de exemplo...\n');

    const result = await createTenant({
      tenantId: 'jcVd1ZDaYY8d2Y9blum', // O ID do seu usuário
      name: 'Minha Empresa Teste',
      cnpj: '12.345.678/0001-90',
      description: 'Tenant criado para teste do sistema',
      enabledModels: ['55', '57'],
    });

    console.log('\n📊 Criação concluída!');
    console.log('   Agora você pode acessar https://integrador-xml.web.app');
    console.log('   e o tenant aparecerá no seletor de clientes.\n');

    return result;
  } catch (error) {
    console.error('\n❌ Falha na criação:', error.message);
    process.exit(1);
  } finally {
    // Desconectar do Firebase
    await admin.app().delete();
  }
}

// Se for chamado diretamente (não importado como módulo)
if (require.main === module) {
  createSampleTenant();
}

module.exports = { createTenant };
