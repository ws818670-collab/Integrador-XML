#!/usr/bin/env node
/**
 * Script para integrar XML com Avalara
 * Lê credenciais do Firestore (salvas pelo front-end)
 * Fluxo: Firestore → Autenticar → Enviar JSON → Salvar resposta
 */

const fs = require('fs');
const https = require('https');
const admin = require('firebase-admin');
const path = require('path');

// Inicializar Firebase Admin
const serviceAccountPath = './account service key.json';

if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ ERRO: Arquivo "account service key.json" não encontrado');
  console.error('   Este arquivo é necessário para acessar o Firebase\n');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf-8'));
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: serviceAccount.project_id
});

const db = admin.firestore();

// Configuração
const AVALARA_AUTH_URL_SANDBOX = 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token';
const AVALARA_AUTH_URL_PROD = 'https://api-gateway.avalarabrasil.com.br/oauth/token';
const AVALARA_API_URL_SANDBOX = 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const AVALARA_API_URL_PROD = 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const JSON_PATH = './Mapping/JSON-CONVERTIDO.json';

// Função para autenticar com Avalara
async function authenticate(clientId, clientSecret, environment) {
  const authUrl = environment === 'sandbox' ? AVALARA_AUTH_URL_SANDBOX : AVALARA_AUTH_URL_PROD;
  
  return new Promise((resolve, reject) => {
    const authData = `grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}`;
    
    const urlObj = new URL(authUrl);
    const options = {
      hostname: urlObj.hostname,
      port: 443,
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(authData)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: JSON.parse(data)
        });
      });
    });

    req.on('error', reject);
    req.write(authData);
    req.end();
  });
}

async function main() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  INTEGRAÇÃO AVALARA - CREDENCIAIS DO FIREBASE');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // 1. Ler credenciais do Firestore
    console.log('🔐 1. Lendo credenciais do Firestore...');
    const credentialsRef = db.collection('credentials').doc('avalara');
    const credentialsSnap = await credentialsRef.get();

    if (!credentialsSnap.exists) {
      console.error('❌ ERRO: Nenhuma credencial salva no Firestore');
      console.error('   Insira as credenciais Avalara no front-end primeiro\n');
      process.exit(1);
    }

    const credentials = credentialsSnap.data();
    const { clientId, clientSecret, environment, validated, savedAt } = credentials;

    if (!clientId || !clientSecret) {
      console.error('❌ ERRO: Credenciais incompletas no Firestore\n');
      process.exit(1);
    }

    console.log(`   ✅ Credenciais carregadas`);
    console.log(`   🌐 Ambiente: ${environment === 'sandbox' ? '🧪 SANDBOX' : '🚀 PRODUCTION'}`);
    console.log(`   ✓ Salvas em: ${savedAt.toDate().toLocaleString('pt-BR')}\n`);

    // 2. Autenticar com Avalara
    console.log('🔑 2. Autenticando com Avalara...');
    const authResult = await authenticate(clientId, clientSecret, environment);

    if (authResult.statusCode !== 200) {
      console.error('❌ Falha na autenticação');
      console.error('   Status:', authResult.statusCode);
      console.error('   Resposta:', JSON.stringify(authResult.body, null, 2));
      process.exit(1);
    }

    const accessToken = authResult.body.access_token;
    const expiresIn = authResult.body.expires_in;
    console.log(`   ✅ Token obtido (expira em ${expiresIn}s)`);
    console.log(`   Token: ${accessToken.substring(0, 30)}...\n`);

    // 3. Ler JSON convertido
    console.log('📖 3. Lendo JSON convertido...');
    if (!fs.existsSync(JSON_PATH)) {
      console.error(`❌ ERRO: Arquivo não encontrado: ${JSON_PATH}`);
      console.error('   Execute primeiro: node EXECUTAR-CONVERSAO-DIRETA.js\n');
      process.exit(1);
    }
    const jsonContent = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
    console.log('   ✅ JSON carregado\n');

    // 4. Enviar para Avalara
    console.log('🚀 4. Enviando documento para Avalara...');
    const apiUrl = environment === 'sandbox' ? AVALARA_API_URL_SANDBOX : AVALARA_API_URL_PROD;
    
    const apiResponse = await new Promise((resolve, reject) => {
      const urlObj = new URL(apiUrl);
      const jsonString = JSON.stringify(jsonContent);
      const options = {
        hostname: urlObj.hostname,
        port: 443,
        path: urlObj.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(jsonString),
          'Authorization': `Bearer ${accessToken}`
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data ? JSON.parse(data) : null
          });
        });
      });

      req.on('error', reject);
      req.write(jsonString);
      req.end();
    });

    console.log(`   Status HTTP: ${apiResponse.statusCode}\n`);

    // 5. Processar resposta
    if (apiResponse.statusCode === 200 || apiResponse.statusCode === 201) {
      console.log('✅ SUCESSO! Documento enviado para Avalara\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));

      // Salvar resposta em arquivo
      const timestamp = new Date().toISOString().split('T')[0];
      const responseFile = `./Mapping/RESPOSTA-AVALARA-${timestamp}.json`;
      fs.writeFileSync(responseFile, JSON.stringify(apiResponse.body, null, 2));
      console.log(`\n💾 Resposta salva em: ${responseFile}`);

      // Salvar resposta também no Firestore para referência
      const responseRef = db.collection('integration_responses').doc();
      await responseRef.set({
        timestamp: admin.firestore.Timestamp.now(),
        modelo: jsonContent.modelo,
        numeroDocumento: jsonContent.numeroDocumento,
        chaveNFe: jsonContent.chaveNFe,
        environment: environment,
        statusCode: apiResponse.statusCode,
        response: apiResponse.body,
        success: true
      });

      console.log(`📲 Resposta também salva no Firestore\n`);

    } else {
      console.log('❌ Erro ao enviar documento\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));
      
      // Salvar erro no Firestore também
      const errorRef = db.collection('integration_responses').doc();
      await errorRef.set({
        timestamp: admin.firestore.Timestamp.now(),
        modelo: jsonContent.modelo,
        numeroDocumento: jsonContent.numeroDocumento,
        environment: environment,
        statusCode: apiResponse.statusCode,
        response: apiResponse.body,
        success: false,
        error: true
      });

      console.log('\n');
      process.exit(1);
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Executar
main().catch(console.error);
