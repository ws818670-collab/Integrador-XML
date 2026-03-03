#!/usr/bin/env node
/**
 * Script para integrar JSON com Avalara Tax Compliance
 * Fluxo: XML → JSON (correto) → Autenticar Avalara → Enviar documento
 */

const fs = require('fs');
const https = require('https');
const path = require('path');

// Carregar variáveis de ambiente
require('dotenv').config();

// Configuração
const AVALARA_AUTH_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token';
const AVALARA_API_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const JSON_PATH = './Mapping/JSON-CONVERTIDO.json';

const CLIENT_ID = process.env.AVALARA_SANDBOX_CLIENT_ID;
const CLIENT_SECRET = process.env.AVALARA_SANDBOX_CLIENT_SECRET;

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

async function main() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  INTEGRAÇÃO COM AVALARA TAX COMPLIANCE');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Verificar credenciais
    if (!CLIENT_ID || !CLIENT_SECRET) {
      console.error('❌ ERRO: Credenciais não configuradas');
      console.error('   Configure em .env:');
      console.error('   - AVALARA_SANDBOX_CLIENT_ID');
      console.error('   - AVALARA_SANDBOX_CLIENT_SECRET\n');
      process.exit(1);
    }

    // 1. Autenticar com Avalara
    console.log('🔐 1. Autenticando com Avalara...');
    const authResponse = await httpsRequest(
      AVALARA_AUTH_URL,
      'POST',
      {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      null
    );

    // Fazer requisição com form-urlencoded
    const authReq = new Promise((resolve, reject) => {
      const authData = `grant_type=client_credentials&client_id=${encodeURIComponent(CLIENT_ID)}&client_secret=${encodeURIComponent(CLIENT_SECRET)}`;
      
      const urlObj = new URL(AVALARA_AUTH_URL);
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

    const authResult = await authReq;

    if (authResult.statusCode !== 200) {
      console.error('❌ Falha na autenticação');
      console.error('   Status:', authResult.statusCode);
      console.error('   Resposta:', JSON.stringify(authResult.body, null, 2));
      process.exit(1);
    }

    const accessToken = authResult.body.access_token;
    console.log('   ✅ Token obtido:', accessToken.substring(0, 30) + '...\n');

    // 2. Ler JSON convertido
    console.log('📖 2. Lendo JSON convertido...');
    const jsonContent = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
    console.log('   ✅ JSON carregado\n');

    // 3. Enviar para Avalara
    console.log('🚀 3. Enviando documento para Avalara...');
    const apiResponse = await new Promise((resolve, reject) => {
      const urlObj = new URL(AVALARA_API_URL);
      const options = {
        hostname: urlObj.hostname,
        port: 443,
        path: urlObj.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
      req.write(JSON.stringify(jsonContent));
      req.end();
    });

    // 4. Processar resposta
    console.log(`   Status: ${apiResponse.statusCode}\n`);

    if (apiResponse.statusCode === 200 || apiResponse.statusCode === 201) {
      console.log('✅ SUCESSO! Documento enviado para Avalara\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));

      // Salvar resposta
      fs.writeFileSync('./Mapping/RESPOSTA-AVALARA.json', JSON.stringify(apiResponse.body, null, 2));
      console.log('\n💾 Resposta salva em: ./Mapping/RESPOSTA-AVALARA.json\n');
    } else {
      console.log('❌ Erro ao enviar documento\n');
      console.log('📊 Resposta da API:\n');
      console.log(JSON.stringify(apiResponse.body, null, 2));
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
