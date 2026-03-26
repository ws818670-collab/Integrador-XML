/**
 * Cloud Function que processa XML → JSON → Avalara
 * Usa a mesma lógica dos scripts que funcionaram
 * Updated: 2026-02-12 (Idempotência + Máquina de Estados)
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import axios from 'axios';
import { XMLToJsonConverter } from '../services/xmlToJsonConverter';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { requireTenantAccess, tenantCollection, tenantDoc } from '../services/tenantAccess';
import { IdempotencyManager } from '../services/idempotencyManager';
import { AuditLogger } from '../services/auditLogger';
import { StateManager } from '../services/stateManager';
import TaskQueueManager from '../services/taskQueueManager';
import { XMLValidator } from '../services/xmlValidator';
import { getTenantTaxCodeOverride } from '../services/tenantTaxCodeService';

const db = admin.firestore();
const converter = new XMLToJsonConverter();
const logManager = new IntegrationLogManager();

export const processXMLDirect = functions.https.onCall(async (request) => {
  const logs: string[] = [];
  let logId: string | null = null;
  let tenantId: string | null = null;
  let userId: string | null = null;
  let correlationId: string | null = null;
  
  try {
    if (!request.auth) {
      throw new Error('Usuário não autenticado');
    }

    userId = request.auth.uid;

    const { xmlContent, modelo, operacao, clientName, clientId, tenantId: tenantIdInput, environment } = request.data as { 
      xmlContent: string; 
      modelo: '55' | '57';
      operacao?: 0 | 1;
      clientName?: string;
      clientId?: string;
      tenantId?: string;
      environment?: 'sandbox' | 'production';
    };

    tenantId = tenantIdInput || clientId || null;
    if (!tenantId) {
      throw new Error('tenantId é obrigatório');
    }

    if (tenantIdInput && clientId && tenantIdInput !== clientId) {
      throw new Error('tenantId diferente do clientId informado');
    }

    if (!environment) {
      throw new Error('environment é obrigatório');
    }

    await requireTenantAccess(tenantId, request.auth);

    if (!xmlContent || !modelo) {
      throw new Error('xmlContent e modelo são obrigatórios');
    }

    // ✅ VALIDAÇÃO XML: Validação rápida (size, format) - rejeita cedo sem criar log
    const quickValidation = XMLValidator.validateQuick(xmlContent, 10); // 10MB max
    if (!quickValidation.valid) {
      logs.push(`❌ Validação rápida falhou: ${quickValidation.error}`);
      throw new functions.https.HttpsError(
        'invalid-argument',
        `XML inválido: ${quickValidation.error || 'Erro na validação rápida'}`,
        { logs }
      );
    }
    logs.push(`✅ Validação rápida (size/format): OK`);

    // ✅ IDEMPOTÊNCIA: Verificar se XML já foi processado
    const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);
    logs.push(`🔐 Hash de idempotência: ${hash.substring(0, 16)}...`);

    const idempotency = await IdempotencyManager.checkIdempotency(tenantId, hash);
    if (idempotency.found && idempotency.data) {
      logs.push(`♻️  XML já processado anteriormente`);
      logs.push(`⏰ Último processamento em: ${idempotency.data.createdAt.toDate().toISOString()}`);
      logs.push(`🔁 Reprocessando documento com fluxo completo...`);

      // Increment retry count
      await IdempotencyManager.incrementRetryCount(tenantId, hash);

      // Register idempotent retry attempt in audit log
      await AuditLogger.logIdempotentRetry(
        tenantId,
        request.auth.uid,
        modelo,
        hash,
        idempotency.data.status
      );
    }

    // Criar log no início
    logId = await logManager.createLog(
      tenantId,
      `upload-modelo-${modelo}-${Date.now()}.xml`,
      modelo,
      'processing',
      request.auth.uid
    );
    correlationId = logId;
    await logManager.updateLog(tenantId, logId, { correlationId, environment });
    logs.push(`🧩 CorrelationId: ${correlationId}`);
    logs.push(`📥 Iniciando processamento (Modelo ${modelo})`);

    // ✅ VALIDAÇÃO XML: Validação completa (schema, campos obrigatórios, estrutura)
    const fullValidation = await XMLValidator.validate(xmlContent, modelo);
    if (!fullValidation.valid) {
      logs.push(`❌ Validação completa falhou:`);
      for (const error of fullValidation.errors) {
        logs.push(`  ❌ ${error}`);
      }
      for (const warning of fullValidation.warnings) {
        logs.push(`  ⚠️  ${warning}`);
      }

      // ✅ MÁQUINA DE ESTADOS: Criar estado PENDING e transicionar para FAILED
      await StateManager.createIntegrationState(tenantId, logId, modelo);
      await StateManager.transitionWithError(
        tenantId,
        logId,
        'FAILED',
        `Validação XML falhou: ${fullValidation.errors.join('; ')}`
      );
      await AuditLogger.logStateTransition(
        tenantId,
        userId,
        logId,
        'PENDING',
        'FAILED',
        'Validação XML falhou',
        request
      );

      // Update log with final status
      await logManager.updateLog(tenantId, logId, {
        status: 'failed',
        error: `Validação XML falhou: ${fullValidation.errors.join('; ')}`,
        processLogs: logs
      });

      throw new functions.https.HttpsError(
        'invalid-argument',
        'XML inválido: falhou na validação',
        { logs, errors: fullValidation.errors, warnings: fullValidation.warnings }
      );
    }

    // Log validation success and details
    logs.push(`✅ Validação completa: OK`);
    if (fullValidation.details) {
      logs.push(`📋 Documento:`);
      logs.push(`  • Chave: ${fullValidation.details.chave}`);
      logs.push(`  • Tipo: Modelo ${fullValidation.documentType}`);
      logs.push(`  • CNPJ/CPF: ${fullValidation.details.cnpj}`);
      logs.push(`  • Número: ${fullValidation.details.numero}`);
      logs.push(`  • Série: ${fullValidation.details.serie}`);
      logs.push(`  • Emissão: ${fullValidation.details.dataEmissao}`);
    }
    for (const warning of fullValidation.warnings) {
      logs.push(`  ⚠️  ${warning}`);
    }

    // ✅ MÁQUINA DE ESTADOS: Criar estado PENDING
    await StateManager.createIntegrationState(tenantId, logId, modelo);
    
    // ✅ MÁQUINA DE ESTADOS: Transicionar para PROCESSING
    await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'Iniciando processamento');
    await AuditLogger.logStateTransition(tenantId, userId, logId, 'PENDING', 'PROCESSING', 'Iniciando', request);

    // 1. Ler credenciais do Firestore
    const credDoc = await tenantDoc(tenantId, 'credentials', environment).get();
    if (!credDoc.exists) {
      throw new Error('❌ Credenciais não encontradas no Firestore');
    }

    const credentials = credDoc.data() as {
      clientId: string;
      clientSecret: string;
      environment: 'sandbox' | 'production';
    };

    logs.push(`✅ Credenciais carregadas: ${credentials.environment.toUpperCase()}`);

    // 2. Converter XML → JSON
    logs.push(`🔄 Convertendo XML para JSON...`);
    
    // Log do cliente (se fornecido)
    if (clientName || clientId) {
      logs.push(`🏛️ Cliente: ${clientName || clientId}`);
    }
    const taxCodeOverride = await getTenantTaxCodeOverride(tenantId, environment);
    if (taxCodeOverride?.codigoEmpresa || taxCodeOverride?.codigoContribuinte) {
      logs.push(
        `🏷️ Parametrizacao ativa (${environment.toUpperCase()}): ` +
        `empresa=${taxCodeOverride.codigoEmpresa || '-'} | contribuinte=${taxCodeOverride.codigoContribuinte || '-'}`
      );
    }
    logs.push(`🔍 CLIENTE PARAMS: clientName="${clientName}", clientId="${clientId}"`);
    
    const jsonDocument = modelo === '55' 
      ? await converter.convertNFe55(xmlContent, {
          clientName,
          clientId,
          environment,
          taxCodeOverride,
        })
      : await converter.convertCTe57(xmlContent, {
          operacao,
          clientName,
          clientId,
          environment,
          taxCodeOverride,
        });

    logs.push(`✅ JSON convertido`);
    const docBefore = (jsonDocument as any);
    logs.push(`🔍 ANTES MAPPING - codigoEmpresa: "${docBefore.codigoEmpresa}", codigoContribuinte: "${docBefore.codigoContribuinte}"`);
    logs.push(`🔍 operacao: ${docBefore.operacao}`);
    
    // Validar estrutura CRÍTICA
    const doc = jsonDocument as any;
    
    // Validação 1: parceiro.endereco deve ser STRING
    if (typeof doc.parceiro?.endereco !== 'string') {
      logs.push(`❌ ERRO CRÍTICO: parceiro.endereco não é string!`);
      logs.push(`Tipo detectado: ${typeof doc.parceiro?.endereco}`);
      logs.push(`Valor: ${JSON.stringify(doc.parceiro?.endereco)}`);
      throw new Error('Estrutura JSON incorreta: parceiro.endereco deve ser string');
    }
    
    // Validação 2: datas não deve existir
    if ('datas' in doc) {
      logs.push(`❌ ERRO CRÍTICO: objeto 'datas' encontrado (não deveria existir)!`);
      throw new Error('Estrutura JSON incorreta: objeto datas não deve existir');
    }
    
    // Validação 3: dataEmissao deve estar na raiz
    if (!doc.dataEmissao) {
      logs.push(`❌ ERRO CRÍTICO: dataEmissao não encontrado na raiz!`);
      throw new Error('Estrutura JSON incorreta: dataEmissao deve estar na raiz');
    }
    
    // Validação 4: cfop dos itens deve ser string/number
    if (doc.itens && doc.itens.length > 0) {
      const firstItem = doc.itens[0];
      if (typeof firstItem.cfop === 'object' && firstItem.cfop !== null) {
        logs.push(`❌ ERRO CRÍTICO: cfop é objeto (deveria ser string/number)!`);
        logs.push(`Valor: ${JSON.stringify(firstItem.cfop)}`);
        throw new Error('Estrutura JSON incorreta: cfop deve ser string ou número');
      }
    }

    logs.push(`✅ Validações de estrutura: OK`);
    logs.push(`📊 JSON estrutura flat verificada`);

    // 3. Autenticar com Avalara
    logs.push(`🔑 Autenticando com Avalara...`);
    
    const authEndpoint = credentials.environment === 'sandbox'
      ? 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token'
      : 'https://api-gateway.avalarabrasil.com.br/oauth/token';

    const authResponse = await axios.post(
      authEndpoint,
      new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      }
    );

    const accessToken = authResponse.data.access_token;
    logs.push(`✅ Token obtido (expira em ${authResponse.data.expires_in}s)`);

    // ✅ MÁQUINA DE ESTADOS: Transicionar para SENT
    await StateManager.transitionState(tenantId, logId, 'SENT', 'XML enviado para Avalara');
    await AuditLogger.logStateTransition(tenantId, userId, logId, 'PROCESSING', 'SENT', 'XML enviado', request);

    // 4. Enviar para Avalara
    logs.push(`🚀 Enviando documento para Avalara Tax Compliance...`);
    
    const apiEndpoint = credentials.environment === 'sandbox'
      ? 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe'
      : 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';

    const response = await axios.post(apiEndpoint, jsonDocument, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    });

    logs.push(`✅ HTTP ${response.status} ${response.statusText}`);
    logs.push(`📊 Resposta da API:`);
    logs.push(JSON.stringify(response.data, null, 2));

    // Armazenar ID Avalara para polling posterior
    const avalaraId = response.data;
    logs.push(`📝 ID Avalara obtido: ${avalaraId}`);

    // Salvar resposta inicial no Firestore
    const responseDoc = {
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      modelo,
      statusCode: response.status,
      request: jsonDocument,
      response: response.data,
      avalaraId,
      environment
    };

    await tenantCollection(tenantId, 'integration_responses').add(responseDoc);
    logs.push(`💾 Resposta inicial salva no Firestore`);

    // Atualizar log com ID Avalara
    if (logId && tenantId) {
      await logManager.updateLog(tenantId, logId, {
        status: 'pending',
        integrationId: avalaraId,
        processLogs: logs
      });
    }

    // ✅ Armazenar avalaraId no State para polling assíncrono
    await StateManager.setAvalaraId(tenantId, logId, avalaraId);

    // Aguardar 10s antes de consultar o status (Avalara precisa de tempo para processar)
    await new Promise((resolve) => setTimeout(resolve, 10000));

    // Consultar status da integração via GET direto
    let finalStatus: 'pending_polling' | 'confirmed' | 'rejected' = 'pending_polling';
    let finalMessage = 'XML enviado com sucesso.';

    try {
      const pollingEndpoint = environment === 'sandbox'
        ? `https://api-taxcompliance.sandbox.avalarabrasil.com.br/v2/integration/${avalaraId}`
        : `https://api-taxcompliance.avalarabrasil.com.br/v2/integration/${avalaraId}`;
      const statusResponse = await axios.get(pollingEndpoint, {
        validateStatus: (status) => (status >= 200 && status < 300) || status === 204,
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (statusResponse.status === 204 || !statusResponse.data) {
        finalStatus = 'pending_polling';
        finalMessage = 'XML enviado com sucesso. Status ainda pendente — consulte manualmente para acompanhar.';
        logs.push('📡 Status da integração: HTTP 204 | PENDING');
      } else {
        const effectiveHttpStatus = Number(statusResponse.data?.httpStatusCode || statusResponse.status || 200);
        const normalizedStatus = String(
          statusResponse.data?.status
          || statusResponse.data?.integrationStatus
          || (effectiveHttpStatus >= 400 ? 'REJECTED' : 'CONFIRMED')
        ).toUpperCase();
        const details = statusResponse.data?.message
          || statusResponse.data?.result?.title
          || (statusResponse.data?.result?.errors ? JSON.stringify(statusResponse.data.result.errors) : undefined);

        logs.push(`📡 Status da integração: HTTP ${effectiveHttpStatus} | ${normalizedStatus}`);
        if (details && effectiveHttpStatus !== 204) {
          logs.push(`💬 Mensagem: ${details}`);
        }

        if (normalizedStatus === 'CONFIRMED' || normalizedStatus === 'APROVED') {
          finalStatus = 'confirmed';
          finalMessage = 'XML enviado e confirmado.';
        } else if (normalizedStatus === 'REJECTED' || normalizedStatus === 'DENIED') {
          finalStatus = 'rejected';
          finalMessage = `Documento rejeitado: ${details || 'Sem detalhes'}`;
          logs.push(`❌ ${finalMessage}`);
        } else {
          finalStatus = 'pending_polling';
          finalMessage = 'XML enviado com sucesso. Status ainda pendente — consulte manualmente para acompanhar.';
        }
      }
    } catch (statusError: any) {
      logs.push(`⚠️ Não foi possível consultar o status da integração: ${statusError.message || String(statusError)}`);
      finalStatus = 'pending_polling';
      finalMessage = 'XML enviado com sucesso, mas status não pôde ser consultado agora.';
    }

    // ✅ IDEMPOTÊNCIA: Salvar resultado para futuras tentativas
    await IdempotencyManager.saveSuccess(tenantId, hash, xmlContent, modelo, {
      integrationId: avalaraId,
      statusCode: response.status,
      json: jsonDocument
    });

    return {
      success: finalStatus !== 'rejected',
      integrationId: avalaraId,
      status: finalStatus,
      message: finalMessage,
      logs,
      json: jsonDocument,
      correlationId
    };

  } catch (error: any) {
    const errorMsg = error.response?.data 
      ? JSON.stringify(error.response.data, null, 2)
      : error.message || String(error);
    
    logs.push(`❌ ERRO: ${errorMsg}`);
    
    // Se for erro de validação do Avalara, mostrar detalhes
    if (error.response?.status === 400) {
      logs.push(`⚠️ Erro de validação da Avalara (HTTP 400)`);
      if (error.response.data) {
        logs.push(`Detalhes: ${JSON.stringify(error.response.data, null, 2)}`);
      }
    }

    // ✅ MÁQUINA DE ESTADOS: Transicionar para FAILED
    if (logId && tenantId && userId) {
      // Determine which state to transition from
      const currentState = await StateManager.getState(tenantId, logId);
      const fromState = currentState?.currentState || 'PROCESSING';
      
      await StateManager.transitionWithError(
        tenantId, 
        logId, 
        'FAILED', 
        errorMsg,
        { statusCode: error.response?.status }
      );
      await AuditLogger.logStateTransition(tenantId, userId, logId, fromState, 'FAILED', errorMsg, request);
    }

    // Atualizar log com erro
    if (logId && tenantId) {
      await logManager.updateLog(tenantId, logId, {
        status: 'failed',
        error: errorMsg,
        processLogs: logs
      });
    }

    throw new functions.https.HttpsError(
      'internal',
      `Falha ao processar: ${errorMsg}`,
      { logs }
    );
  }
});
