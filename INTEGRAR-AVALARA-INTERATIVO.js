#!/usr/bin/env node
/**
 * Script para integrar JSON com Avalara Tax Compliance
 * Lê credenciais de credentials.json (gerado pelo front-end)
 */

const fs = require('fs');
const https = require('https');
const path = require('path');
const readline = require('readline');

// Configuração
const AVALARA_AUTH_URL_SANDBOX = 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token';
const AVALARA_AUTH_URL_PROD = 'https://api-gateway.avalarabrasil.com.br/oauth/token';
const AVALARA_API_URL_SANDBOX = 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const AVALARA_API_URL_PROD = 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const JSON_PATH = './Mapping/JSON-CONVERTIDO.json';
const CREDENTIALS_PATH = './credentials.json';

// Função para ler credenciais do usuário via terminal
async function readCredentialsFromInput() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('  CREDENCIAIS AVALARA');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    rl.question('🔑 Digite seu Client ID: ', (clientId) => {
      rl.question('🔐 Digite seu Client Secret: ', (clientSecret) => {
        rl.question('🌐 Ambiente (sandbox/production) [sandbox]: ', (environment) => {
          rl.close();
          resolve({
            clientId: clientId.trim(),
            clientSecret: clientSecret.trim(),
            environment: (environment.trim() || 'sandbox') as 'sandbox' | 'production'
          });
        });
      });
    });
  });
}

// Função helper para fazer requisições HTTPS
function httpsRequest(url, method, headers, body = null) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: 443,
      path: urlObj.pathname + (urlObj.search || ''),
      method: method,
      headers: headers
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data ? JSON.parse(data) : null
          });
        } catch (e) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data
          });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Função para autenticar e obter token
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
  console.log('  INTEGRAÇÃO AVALARA - EXECUÇÃO DIRETA');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Tentar ler credentials.json primeiro
    let credentials = null;
    if (fs.existsSync(CREDENTIALS_PATH)) {
      console.log('📖 Lendo credenciais de credentials.json...\n');
      const credsContent = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
      credentials = JSON.parse(credsContent);
    } else {
      // Senão, solicitar via terminal
      credentials = await readCredentialsFromInput();
      
      // Salvar para próxima vez
      fs.writeFileSync(CREDENTIALS_PATH, JSON.stringify(credentials, null, 2));
      console.log(`\n💾 Credenciais salvas em: ${CREDENTIALS_PATH}\n`);
    }

    const { clientId, clientSecret, environment } = credentials;

    if (!clientId || !clientSecret) {
      console.error('❌ ERRO: Credenciais incompletas\n');
      process.exit(1);
    }

    console.log(`🌐 Ambiente: ${environment === 'sandbox' ? '🧪 SANDBOX' : '🚀 PRODUCTION'}\n`);

    // 1. Autenticar com Avalara
    console.log('🔐 1. Autenticando com Avalara...');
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

    // 2. Ler JSON convertido
    console.log('📖 2. Lendo JSON convertido...');
    if (!fs.existsSync(JSON_PATH)) {
      console.error(`❌ ERRO: Arquivo não encontrado: ${JSON_PATH}`);
      console.error('   Execute primeiro: node EXECUTAR-CONVERSAO-DIRETA.js\n');
      process.exit(1);
    }
    const jsonContent = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
    console.log('   ✅ JSON carregado\n');

    // 3. Enviar para Avalara
    console.log('🚀 3. Enviando documento para Avalara...');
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

    // 4. Processar resposta
    if (apiResponse.statusCode === 200 || apiResponse.statusCode === 201) {
      console.log('✅ SUCESSO! Documento enviado para Avalara\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));

      // Salvar resposta
      const timestamp = new Date().toISOString().split('T')[0];
      const responseFile = `./Mapping/RESPOSTA-AVALARA-${timestamp}.json`;
      fs.writeFileSync(responseFile, JSON.stringify(apiResponse.body, null, 2));
      console.log(`\n💾 Resposta salva em: ${responseFile}\n`);
    } else {
      console.log('❌ Erro ao enviar documento\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));
      console.log('\n');
      process.exit(1);
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Executar
main().catch(console.error);
