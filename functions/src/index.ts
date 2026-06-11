import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { XMLToJsonConverter } from './services/xmlToJsonConverter';
import { AvalaraFiscalService } from './services/avalaraFiscalService';
import { IntegrationLogManager } from './services/integrationLogManager';
import { StorageService } from './services/storageService';
import { AvalaraCredentials } from './types';
import { requireTenantAccess, tenantCollection, tenantDoc } from './services/tenantAccess';
import { getCompleteCredentials } from './services/credentialsHelper';
import { getAvalaraToken } from './services/avalaraTokenManager';
import { SecretManagerService } from './services/secretManager';
import { AuditLogger } from './services/auditLogger';
import { IdempotencyManager } from './services/idempotencyManager';
import { StateManager } from './services/stateManager';
import TaskQueueManager from './services/taskQueueManager';
import { XMLValidator } from './services/xmlValidator';
import { getTenantTaxCodeOverride } from './services/tenantTaxCodeService';

// Inicializar Firebase Admin
admin.initializeApp();

const db = admin.firestore();
const converter = new XMLToJsonConverter();
const logManager = new IntegrationLogManager();
const storageService = new StorageService();
const secretManager = new SecretManagerService();

// Nova função direta (baseada nos scripts que funcionaram)
export { processXMLDirect } from './callables/processXMLDirect';

// Deletar logs selecionados pelo usuário
export const deleteIntegrationLogs = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Não autenticado');
  }

  const { tenantId, logIds } = request.data as { tenantId: string; logIds: string[] };

  if (!tenantId || !Array.isArray(logIds) || logIds.length === 0) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId e logIds são obrigatórios');
  }

  await requireTenantAccess(tenantId, request.auth);

  const BATCH_SIZE = 500;
  for (let i = 0; i < logIds.length; i += BATCH_SIZE) {
    const chunk = logIds.slice(i, i + BATCH_SIZE);
    const batch = db.batch();
    for (const logId of chunk) {
      batch.delete(tenantCollection(tenantId, 'integration_logs').doc(logId));
    }
    await batch.commit();
  }

  await AuditLogger.logLogsDeleted(request.auth.uid, tenantId, logIds.length, request);

  return { success: true, deleted: logIds.length };
});

// Handler assíncrono de polling com Cloud Tasks (retry exponencial)
export { processPollingTask } from './callables/processPollingTask';

// Gerar URL assinada para download de arquivos (evita CORS)
export { getSignedUrl } from './callables/getSignedUrl';

// Obter conteúdo de arquivo JSON (evita CORS pelo backend)
export { getJsonContent } from './callables/getJsonContent';

// Criar usuários de forma segura (sem fazer login automático)
export { createUserSecurely } from './callables/createUserSecurely';

// Vincular usuários aos clientes/tenants
export { linkUserToClients } from './callables/linkUserToClientsCallable';

// Salvar credenciais Avalara de forma segura (clientSecret no Secret Manager)
export { saveCredentialsSecurely } from './callables/saveCredentialsSecurely';

// Excluir credenciais Avalara de forma segura (Firestore + Secret Manager)
export { deleteCredentialsSecurely } from './callables/deleteCredentialsSecurely';

// Consulta manual de status de integração (1 tentativa on-demand)
export { checkIntegrationStatusManual } from './callables/checkIntegrationStatusManual';

// Importacao de parametrizacao de codigos por cliente/ambiente via Excel
export { uploadTenantTaxCodeMappingsExcel } from './callables/uploadTenantTaxCodeMappingsExcel';

// Atualização de dados básicos de um tenant (admin-only)
export { updateTenant } from './callables/updateTenant';

// Gerenciar políticas de retenção e cleanup de dados
export { manageRetention } from './callables/manageRetention';

// Limpeza automática de dados expirados (Cloud Scheduler - diariamente às 02:00 UTC)
export { cleanupExpiredData } from './callables/cleanupExpiredData';

// Queries otimizadas de logs (com índices)
export { queryLogs, getLogStats, checkLogsIntegrity, migrateOldLogs } from './callables/logsQueryCallable';

// Sistema de plugins para mapeamentos por cliente
export { applyMappingWithPlugins, listMappingPlugins, validateMappingPlugins } from './callables/mappingPluginsCallable';

// Versionamento de regras fiscais (com auditoria e rollback)
export {
  createFiscalRuleVersion,
  activateFiscalRuleVersion,
  listFiscalRuleVersions,
  recordRuleApplication,
  requestFiscalRollback,
  getFiscalRuleStats,
  deprecateFiscalRuleVersion
} from './callables/fiscalRuleVersionCallable';

// Validação de qualidade de dados externos
export {
  validateExternalData,
  getDataQualityReport,
  checkDataConsistency
} from './callables/externalDataQualityCallable';

// Health Check (admin only)
export const healthCheck = functions.https.onRequest(async (req, res) => {
  try {
    // Validar token Firebase
    const token = req.headers.authorization?.split('Bearer ')[1];
    if (!token) {
      res.status(401).json({ error: 'Token não fornecido' });
      return;
    }

    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
    } catch (error) {
      res.status(401).json({ error: 'Token inválido ou expirado' });
      return;
    }

    // Validar role admin
    if (decodedToken.role !== 'admin') {
      res.status(403).json({ error: 'Acesso restrito: apenas admins' });
      return;
    }

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      authenticated: true,
      role: decodedToken.role
    });
  } catch (error) {
    console.error('Health check error:', error);
    res.status(500).json({ 
      error: 'Erro ao verificar saúde',
      message: error instanceof Error ? error.message : String(error)
    });
  }
});

// 🧹 FUNÇÃO DE DESENVOLVIMENTO: Limpar logs (apenas em desenvolvimento)
export const clearOldLogs = functions.https.onCall(async (request) => {
  try {
    // ⚠️ Apenas admin pode executar
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Não autenticado');
    }

    const isAdmin = request.auth.token.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas admin pode limpar logs');
    }

    const data = request.data as { tenantId?: string };
    if (!data?.tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    await requireTenantAccess(data.tenantId, request.auth);

    // Deletar todos os logs do tenant em chunks de 500 (limite do Firestore)
    const snapshot = await tenantCollection(data.tenantId, 'integration_logs').get();
    const BATCH_SIZE = 500;
    for (let i = 0; i < snapshot.docs.length; i += BATCH_SIZE) {
      const chunk = snapshot.docs.slice(i, i + BATCH_SIZE);
      const batch = db.batch();
      chunk.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }

    // 📋 Registrar auditoria
    await AuditLogger.logLogsDeleted(
      request.auth.uid,
      data.tenantId,
      snapshot.size,
      request
    );

    console.log(`🧹 Deletados ${snapshot.size} logs antigos`);
    return { success: true, deleted: snapshot.size, message: 'Logs limpos com sucesso' };
  } catch (error) {
    console.error('❌ Erro ao limpar logs:', error);
    throw new functions.https.HttpsError(
      'internal',
      `Erro ao limpar logs: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

// Autenticar no Avalara (obter/refreshar token)
export const avalaraAuth = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new Error('Usuário não autenticado');
    }

    const data = request.data as Partial<AvalaraCredentials> & { tenantId: string };

    // Validar entrada
    if (!data.clientId || !data.environment || !data.tenantId) {
      throw new Error('Dados incompletos: clientId, environment e tenantId são obrigatórios');
    }

    await requireTenantAccess(data.tenantId, request.auth);

    console.log('💳 Autenticando credenciais para ambiente:', data.environment);

    // Se clientSecret foi enviado no payload, usa-o diretamente para validar
    // e também salva no Secret Manager para usos futuros.
    let credentials: AvalaraCredentials | null = null;
    if (data.clientSecret) {
      console.log('🔐 Salvando clientSecret no Secret Manager...');
      await secretManager.saveSecret(data.tenantId, data.environment, data.clientSecret);
      // Invalidar cache para forçar re-autenticação com as novas credenciais
      try {
        await admin.firestore()
          .collection('tenants').doc(data.tenantId)
          .collection('auth_cache').doc(data.environment)
          .delete();
      } catch { /* não-crítico */ }
      credentials = {
        clientId: data.clientId,
        clientSecret: data.clientSecret,
        environment: data.environment,
      };
    } else {
      // Sem secret no payload: tenta usar credenciais já persistidas
      credentials = await getCompleteCredentials(data.tenantId, data.environment);
    }

    if (!credentials || !credentials.clientSecret) {
      throw new Error('clientSecret não encontrado. Salve as credenciais primeiro.');
    }

    // Testar autenticação na Avalara
    let token: string;
    try {
      token = await getAvalaraToken(data.tenantId, data.environment);
    } catch (authErr) {
      throw new Error(`AUTH_FAILURE: Falha ao autenticar na Avalara: ${authErr instanceof Error ? authErr.message : String(authErr)}`);
    }

    if (!token) {
      throw new Error('Token não foi retornado pela API Avalara');
    }

    console.log('✅ Token obtido com sucesso');

    // Salvar metadata no Firestore (SEM clientSecret)
    await tenantDoc(data.tenantId, 'credentials', data.environment).set({
      clientId: data.clientId,
      environment: data.environment,
      hasSecret: true,
      lastTokenAt: admin.firestore.Timestamp.now(),
      updatedAt: admin.firestore.Timestamp.now(),
      updatedBy: request.auth.uid,
    }, { merge: true });

    // 📋 Registrar auditoria
    await AuditLogger.logAuthValidated(
      request.auth.uid,
      data.tenantId,
      data.environment,
      data.clientId,
      request
    );

    return {
      success: true,
      message: 'Autenticação bem-sucedida',
      environment: data.environment
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('❌ Erro na autenticação:', errorMessage);
    
    // 📋 Registrar falha de autenticação
    const tenantId = (request.data as any)?.tenantId;
    const environment = (request.data as any)?.environment;
    if (tenantId && environment) {
      await AuditLogger.logAuthFailure(
        request.auth?.uid || 'unknown',
        tenantId,
        environment,
        errorMessage,
        request
      );
    }
    
    throw new functions.https.HttpsError(
      'internal',
      `Falha ao autenticar: ${errorMessage}`
    );
  }
});

// Processar XML manualmente
export const processXMLManual = functions.https.onCall(
  async (request) => {
    const logs: string[] = [];
    let jsonFileName: string | null = null;
    let responseFileName: string | null = null;
    let correlationId: string | null = null;
    let currentTenantId: string | null = null;
    let currentLogId: string | null = null;
    
    try {
      if (!request.auth) {
        throw new Error('Usuário não autenticado');
      }

      const data = request.data as {
        tenantId: string;
        modelo: '55' | '57';
        filePath: string;
        operacao?: 0 | 1;
        environment?: 'sandbox' | 'production'; // Ambiente para buscar credenciais
        clientName?: string;
        clientId?: string;
      };
      const { tenantId, modelo, filePath, environment = 'sandbox', operacao, clientName, clientId } = data;
      currentTenantId = tenantId;

      if (!tenantId) {
        throw new Error('tenantId é obrigatório');
      }

      await requireTenantAccess(tenantId, request.auth);

      // Criar log no início para registrar qualquer falha (incluindo credenciais ausentes)
      currentLogId = await logManager.createLog(tenantId, filePath, modelo, 'processing', request.auth.uid);
      correlationId = currentLogId;
      await logManager.updateLog(tenantId, currentLogId, { correlationId, environment });

      // Buscar credenciais completas (Firestore + Secret Manager)
      const credentials = await getCompleteCredentials(tenantId, environment);

      if (!credentials || !credentials.clientSecret) {
        throw new Error('Credenciais não encontradas ou incompletas. Configure-as primeiro.');
      }
      
      logs.push(`✅ Credenciais carregadas`);

      const logId = currentLogId;
      if (!logId) {
        throw new Error('Falha ao criar log inicial da integração');
      }

      // ✅ MÁQUINA DE ESTADOS: Criar estado PENDING
      await StateManager.createIntegrationState(tenantId, logId, modelo, filePath);

      try {
        // Obter XML do Storage
        const xmlContent = await storageService.getXML(filePath);

        // ✅ VALIDAÇÃO XML: Validação rápida (size, format) - rejeita cedo
        const quickValidation = XMLValidator.validateQuick(xmlContent, 10); // 10MB max
        if (!quickValidation.valid) {
          logs.push(`❌ Validação rápida falhou: ${quickValidation.error}`);
          
          // Transicionar para FAILED
          await StateManager.transitionWithError(
            tenantId,
            logId,
            'FAILED',
            `Validação rápida falhou: ${quickValidation.error}`
          );
          await AuditLogger.logStateTransition(
            tenantId,
            request.auth.uid,
            logId,
            'PENDING',
            'FAILED',
            'Validação rápida falhou',
            request,
            environment
          );

          await logManager.updateLog(tenantId, logId, {
            status: 'failed',
            error: `Validação rápida falhou: ${quickValidation.error}`,
            processLogs: logs
          });

          throw new functions.https.HttpsError(
            'invalid-argument',
            `XML inválido: ${quickValidation.error}`,
            { logs, correlationId }
          );
        }

        // ✅ MÁQUINA DE ESTADOS: Transicionar para PROCESSING
        await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'Iniciando processamento');
        await AuditLogger.logStateTransition(tenantId, request.auth.uid, logId, 'PENDING', 'PROCESSING', 'Iniciando processamento', request, environment);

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

          // Transicionar para FAILED
          await StateManager.transitionWithError(
            tenantId,
            logId,
            'FAILED',
            `Validação XML falhou: ${fullValidation.errors.join('; ')}`
          );
          await AuditLogger.logStateTransition(
            tenantId,
            request.auth.uid,
            logId,
            'PROCESSING',
            'FAILED',
            'Validação XML falhou',
            request,
            environment
          );

          await logManager.updateLog(tenantId, logId, {
            status: 'failed',
            error: `Validação XML falhou: ${fullValidation.errors.join('; ')}`,
            processLogs: logs
          });

          throw new functions.https.HttpsError(
            'invalid-argument',
            'XML inválido: falhou na validação',
            { logs, errors: fullValidation.errors, warnings: fullValidation.warnings, correlationId }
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

        // ✅ IDEMPOTÊNCIA: Verificar se XML já foi processado
        const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);

        const idempotency = await IdempotencyManager.checkIdempotency(tenantId, hash);
        if (idempotency.found && idempotency.data) {
          logs.push(`⏰ Último processamento em: ${idempotency.data.createdAt.toDate().toISOString()}`);
          logs.push(`🔁 Reprocessando documento com fluxo completo...`);

          await IdempotencyManager.incrementRetryCount(tenantId, hash);
          await AuditLogger.logIdempotentRetry(
            tenantId,
            request.auth.uid,
            modelo,
            hash,
            idempotency.data.status,
            request
          );
        }

        // Converter para JSON

        // Log do cliente (se fornecido)
        if (clientName || clientId) {
          logs.push(`🏛️ Cliente: ${clientName || clientId}`);
        }

        const taxCodeOverride = await getTenantTaxCodeOverride(tenantId, environment, {
          xmlContent,
          modelo,
          operacao,
        });
        if (taxCodeOverride?.codigoEmpresa || taxCodeOverride?.codigoContribuinte) {
          logs.push(
            `🏷️ Parametrizacao ativa (${environment.toUpperCase()}): ` +
            `empresa=${taxCodeOverride.codigoEmpresa || '-'} | contribuinte=${taxCodeOverride.codigoContribuinte || '-'}`
          );
        }
        
        const jsonDocument =
          modelo === '55'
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
        logs.push(`✅ JSON CONVERTIDO`);
        
        const jsonPayload = JSON.stringify(jsonDocument, null, 2);
        
        // Salvar JSON em arquivo no Storage ANTES de enviar
        const timestamp = new Date().toISOString().split('T')[0] + '_' + Date.now();
        const xmlFileName = filePath.split('/').pop()?.replace('.xml', '') || 'arquivo';
        
        // Usar path com tenant se fornecido: {tenantId}/nfe-55/json-enviados/...
        const jsonSubfolder = `${modelo === '55' ? '55' : '57'}/json-enviados`;
        jsonFileName = tenantId 
          ? `${tenantId}/nfe-${jsonSubfolder}/${xmlFileName}_${timestamp}.json`
          : `${jsonSubfolder}/${xmlFileName}_${timestamp}.json`; // Legacy path
        
        try {
          await storageService.saveJSON(jsonFileName, jsonPayload, tenantId);
        } catch (saveError) {
          logs.push(`⚠️ Erro ao salvar JSON: ${saveError instanceof Error ? saveError.message : String(saveError)}`);
        }

        // Enviar ao Avalara
        const apiEndpoint = credentials.environment === 'sandbox' 
          ? 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe'
          : 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
        logs.push(`🔗 ENDPOINT DA API: ${apiEndpoint}`);
        logs.push(`🌍 AMBIENTE: ${credentials.environment.toUpperCase()}`);
        
        // ✅ MÁQUINA DE ESTADOS: Transicionar para SENT
        await StateManager.transitionState(tenantId, logId, 'SENT', 'XML enviado para Avalara');
        await AuditLogger.logStateTransition(tenantId, request.auth.uid, logId, 'PROCESSING', 'SENT', 'XML enviado', request, environment);

        const fiscalService = new AvalaraFiscalService(credentials, tenantId);
        const integrationResponse = await fiscalService.sendFiscalDocument(jsonDocument as any);
        const integrationId = typeof integrationResponse === 'string'
          ? integrationResponse
          : integrationResponse?.id;
        const integrationStatus = typeof integrationResponse === 'string'
          ? undefined
          : integrationResponse?.status;

        logs.push(`📊 HTTP STATUS: 200 OK`);
        logs.push(`🆔 ID de Integração: ${integrationId || 'N/A'}`);
        if (integrationStatus) {
          logs.push(`📋 Status: ${integrationStatus}`);
        }
        
        // Salvar ID de Avalara no estado
        if (integrationId) {
          await StateManager.setAvalaraId(tenantId, logId, integrationId);
        }
        
        // Salvar response também (usar mesmo padrão de path do JSON enviado)
        const responseSubfolder = `${modelo === '55' ? '55' : '57'}/json-enviados`;
        responseFileName = tenantId
          ? `${tenantId}/nfe-${responseSubfolder}/${xmlFileName}_response_${timestamp}.json`
          : `${responseSubfolder}/${xmlFileName}_response_${timestamp}.json`; // Legacy path
          
        try {
          await storageService.saveJSON(responseFileName, JSON.stringify(integrationResponse, null, 2), tenantId);
        } catch (saveError) {
          logs.push(`⚠️ Erro ao salvar Response: ${saveError instanceof Error ? saveError.message : String(saveError)}`);
        }

        // Polling assíncrono em background para não bloquear a UX de nota única.
        let finalStatus: 'pending_polling' | 'confirmed' | 'rejected' = 'pending_polling';
        let finalMessage = 'XML enviado com sucesso. A confirmação será atualizada automaticamente em segundo plano.';
        let finalError: string | undefined;

        if (integrationId) {
          try {
            await TaskQueueManager.enqueuePollingTask(tenantId, logId, modelo, 2, 1);
            logs.push('⏳ Polling assíncrono agendado para acompanhar o retorno da Avalara.');
          } catch (enqueueError: any) {
            logs.push(`⚠️ Não foi possível agendar o polling automático: ${enqueueError.message || String(enqueueError)}`);
            finalMessage = 'XML enviado com sucesso, mas o acompanhamento automático não foi agendado. Use a consulta manual para verificar o status.';
          }
        } else {
          finalMessage = 'XML enviado com sucesso, mas sem ID de integração para acompanhamento automático.';
        }

        // ✅ IDEMPOTÊNCIA: Salvar resposta inicial para futuras respostas
        await IdempotencyManager.saveSuccess(
          tenantId,
          hash,
          xmlContent,
          modelo,
          {
            integrationId,
            status: finalStatus,
            avalaraId: integrationId
          }
        );

        // Atualizar log como pendente aguardando retorno assíncrono da Avalara.
        await logManager.updateLog(tenantId, logId, {
          status: 'pending',
          integrationId,
          error: finalError,
          processLogs: logs,
          jsonFileName: jsonFileName || undefined,
          jsonData: jsonDocument,  // ✅ Gravar JSON processado no Firestore
          responseFileName: responseFileName || undefined
        });

        logs.push('✅ XML enviado com sucesso - aguardando confirmação assíncrona da Avalara');

        return {
          success: true,
          integrationId,
          status: finalStatus,
          message: finalMessage,
          logs,
          correlationId
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        
        // Dividir erro grande em partes para exibir melhor
        if (errorMsg.length > 1000) {
          logs.push(`❌ ERRO (PARTE 1):\n${errorMsg.substring(0, errorMsg.length / 2)}`);
          logs.push(`❌ ERRO (PARTE 2):\n${errorMsg.substring(errorMsg.length / 2)}`);
        } else {
          logs.push(`❌ ERRO COMPLETO:\n${errorMsg}`);
        }
        
        // ✅ MÁQUINA DE ESTADOS: Transicionar para FAILED
        await StateManager.transitionWithError(tenantId, logId, 'FAILED', errorMsg);
        await AuditLogger.logStateTransition(tenantId, request.auth.uid, logId, 'PROCESSING', 'FAILED', errorMsg, request, environment);
        
        await logManager.updateLog(tenantId, logId, {
          status: 'failed',
          error: errorMsg,
          processLogs: logs,
          jsonFileName: jsonFileName || undefined,
          responseFileName: responseFileName || undefined
        });
        throw error;
      }
    } catch (error) {
      console.error('Erro ao processar XML:', error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      logs.push(`❌ ERRO FATAL: ${errorMsg}`);

      if (currentTenantId && currentLogId) {
        try {
          await logManager.updateLog(currentTenantId, currentLogId, {
            status: 'failed',
            error: errorMsg,
            processLogs: logs,
            jsonFileName: jsonFileName || undefined,
            responseFileName: responseFileName || undefined,
          });
        } catch (logError) {
          console.error('Erro ao salvar log de falha final:', logError);
        }
      }

      throw new functions.https.HttpsError(
        'internal',
        `Falha ao processar: ${errorMsg}`,
        { logs, correlationId }
      );
    }
  }
);

// Upload de XML via Cloud Function (evita CORS no Storage do navegador)
export const uploadXML = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    const data = request.data as { 
      modelo: '55' | '57'; 
      fileName: string; 
      content: string;
      tenantId: string; // Tenant para isolamento
    };

    if (!data?.modelo || !data?.fileName || !data?.content || !data?.tenantId) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Dados incompletos para upload (modelo, fileName, content, tenantId)'
      );
    }

    await requireTenantAccess(data.tenantId, request.auth);

    const safeName = data.fileName.replace(/[\\/:*?"<>|]/g, '_');
    const stampedName = `${Date.now()}-${safeName}`;

    const filePath = await storageService.uploadXML(
      data.modelo, 
      stampedName, 
      data.content,
      data.tenantId // Passar tenantId para path isolado
    );

    return { success: true, filePath };
  } catch (error) {
    console.error('Erro no upload de XML:', error);
    
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    
    throw new functions.https.HttpsError(
      'internal',
      `Falha ao fazer upload: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

// Obter logs de integração
export const getLogs = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new Error('Usuário não autenticado');
    }

    const data = request.data as {
      tenantId?: string;
      modelo?: string;
      status?: string;
      environment?: 'sandbox' | 'production';
      limit?: number;
    };
    if (!data?.tenantId) {
      throw new Error('tenantId é obrigatório');
    }

    const { isAdmin } = await requireTenantAccess(data.tenantId, request.auth);

    const logs = await logManager.getLogs(data.tenantId, {
      modelo: data.modelo,
      status: data.status,
      environment: data.environment,
      limit: data.limit,
      userId: isAdmin ? undefined : request.auth.uid // Admin vê tudo, user vê apenas seus logs
    });

    return { success: true, logs };
  } catch (error) {
    console.error('Erro ao obter logs:', error);
    throw new functions.https.HttpsError(
      'internal',
      `Falha ao obter logs: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

// Reprocessar integração falha
export const reprocessIntegration = functions.https.onCall(
  async (request) => {
    try {
      if (!request.auth) {
        throw new Error('Usuário não autenticado');
      }

      const data = request.data as {
        tenantId?: string;
        logId: string;
        environment?: 'sandbox' | 'production';
      };

      if (!data.tenantId) {
        throw new Error('tenantId é obrigatório');
      }
      if (!data.environment) {
        throw new Error('environment é obrigatório');
      }

      await requireTenantAccess(data.tenantId, request.auth);

      const logRef = tenantCollection(data.tenantId, 'integration_logs').doc(data.logId);
      const logDoc = await logRef.get();

      if (!logDoc.exists) {
        throw new Error('Log não encontrado');
      }

      const log = logDoc.data() as any;

      // Buscar credenciais completas (Firestore + Secret Manager)
      const credentials = await getCompleteCredentials(data.tenantId, data.environment);
      if (!credentials || !credentials.clientSecret) {
        throw new Error('Credenciais não encontradas ou incompletas. Configure-as primeiro.');
      }

      // Reprocessar o XML
      const xmlContent = await storageService.getXML(log.fileName);
      
      // ✅ VALIDAÇÃO XML: Verificar se ainda é válido
      const quickValidation = XMLValidator.validateQuick(xmlContent, 10);
      if (!quickValidation.valid) {
        throw new Error(`XML inválido: ${quickValidation.error}`);
      }

      // Converter e enviar novamente
      const taxCodeOverride = await getTenantTaxCodeOverride(data.tenantId, data.environment, {
        xmlContent,
        modelo: log.modelo,
        operacao: typeof log?.operacao === 'number' ? log.operacao : undefined,
      });
      const jsonDocument =
        log.modelo === '55'
          ? await converter.convertNFe55(xmlContent, {
              environment: data.environment,
              taxCodeOverride,
            })
          : await converter.convertCTe57(xmlContent, {
              environment: data.environment,
              taxCodeOverride,
            });

      const fiscalService = new AvalaraFiscalService(credentials, data.tenantId);
      const integrationResponse = await fiscalService.sendFiscalDocument(jsonDocument as any);

      // Polling de status
      if (integrationResponse.id) {
        const statusResponse = await fiscalService.pollIntegrationStatus(integrationResponse.id);
        await logManager.updateLog(data.tenantId, data.logId, {
          status: statusResponse.status === 'success' ? 'success' : 'failed',
          integrationId: integrationResponse.id,
          error: statusResponse.message || undefined
        });

        // 📋 Registrar auditoria
        await AuditLogger.logReprocessing(
          request.auth.uid,
          data.tenantId,
          data.logId,
          data.environment,
          'Reprocessamento de falha',
          request
        );

        return { success: statusResponse.status === 'success', status: statusResponse.status };
      }

      await logManager.updateLog(data.tenantId, data.logId, {
        status: 'success',
        integrationId: integrationResponse.id
      });

      // 📋 Registrar auditoria
      await AuditLogger.logReprocessing(
        request.auth.uid,
        data.tenantId,
        data.logId,
        data.environment,
        'Reprocessamento de falha',
        request
      );

      return { success: true, integrationId: integrationResponse.id };
    } catch (error) {
      console.error('Erro ao reprocessar:', error);
      throw new functions.https.HttpsError(
        'internal',
        `Falha ao reprocessar: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
);

// Processamento automático (agendado a cada 1 hora) - Desabilitado temporariamente
// TODO: Atualizar para firebase-functions v6 API
/* 
export const processXMLAutomatic = functions.pubsub.schedule('every 60 minutes').onRun(async (context) => {
  console.log('Iniciando processamento automático de XMLs');

  try {
    // Obter lista de XMLs pendentes (modelo 55)
    const nfe55Files = await storageService.listXMLs('55');
    console.log(`Encontrados ${nfe55Files.length} arquivos NFe 55`);

    // Obter lista de XMLs pendentes (modelo 57)
    const nfe57Files = await storageService.listXMLs('57');
    console.log(`Encontrados ${nfe57Files.length} arquivos NFe 57`);

    // Processar cada arquivo
    for (const filePath of [...nfe55Files, ...nfe57Files]) {
      const modelo = filePath.includes('nfe-55') ? '55' : '57';

      // Verificar se já foi processado (TODO: update to use tenantId)
      const existingLog = await db
        .collection('tenants').doc('default').collection('integration_logs')
        .where('fileName', '==', filePath)
        .where('status', '!=', 'failed')
        .limit(1)
        .get();

      if (existingLog.empty) {
        console.log(`Processando automaticamente: ${filePath}`);
        // Criar log e processar
        // TODO: Implementar se necessário em production
      }
    }

    console.log('Processamento automático concluído');
    return null;
  } catch (error) {
    console.error('Erro no processamento automático:', error);
  }
});
*/

// Cloud Function de teste - Validar credenciais Avalara em sandbox
export const avalaraAuthTest = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new Error('Usuário não autenticado');
    }

    const data = request.data as AvalaraCredentials & { tenantId?: string };

    // Validar entrada
    if (!data.clientId || !data.clientSecret || !data.environment) {
      throw new Error('Credenciais incompletas (clientId, clientSecret e environment são obrigatórios)');
    }

    if (!data.tenantId) {
      throw new Error('tenantId é obrigatório');
    }

    await requireTenantAccess(data.tenantId, request.auth);

    // Modo teste: disponível apenas no emulador local
    if (data.clientId.toLowerCase().includes('test') || data.clientSecret.toLowerCase().includes('test')) {
      if (process.env.FUNCTIONS_EMULATOR !== 'true') {
        throw new functions.https.HttpsError(
          'failed-precondition',
          'Credenciais de teste não são permitidas em produção. Use credenciais reais da Avalara.'
        );
      }
      console.log('🧪 Modo teste ativado - credenciais mockadas (emulador)');
      
      await tenantDoc(data.tenantId, 'credentials', data.environment).set({
        clientId: data.clientId,
        environment: data.environment,
        isTestMode: true,
        lastTokenAt: new Date(),
        updatedAt: new Date()
      }, { merge: true });

      return {
        success: true,
        message: '🧪 Modo teste ativado - credenciais validadas com sucesso',
        environment: data.environment
      };
    }

    // Caso contrário, tentar autenticação real
    console.log('Iniciando autenticação real para ambiente:', data.environment);

    // Persistir credenciais e limpar cache para garantir que o teste usa o secret do payload
    await secretManager.saveSecret(data.tenantId, data.environment, data.clientSecret);
    try {
      await admin.firestore()
        .collection('tenants').doc(data.tenantId)
        .collection('auth_cache').doc(data.environment)
        .delete();
    } catch { /* não-crítico */ }

    let token: string;
    try {
      token = await getAvalaraToken(data.tenantId, data.environment);
    } catch (authErr) {
      throw new Error(`AUTH_FAILURE: Falha ao autenticar na Avalara: ${authErr instanceof Error ? authErr.message : String(authErr)}`);
    }

    if (!token) {
      throw new Error('Token não foi retornado pela API Avalara');
    }

    console.log('✅ Token obtido com sucesso');

    await tenantDoc(data.tenantId, 'credentials', data.environment).set({
      clientId: data.clientId,
      environment: data.environment,
      isTestMode: false,
      lastTokenAt: new Date(),
      updatedAt: new Date()
    }, { merge: true });

    return {
      success: true,
      message: '✅ Autenticação bem-sucedida',
      environment: data.environment
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('❌ Erro na autenticação:', errorMessage);
    
    // Se for erro de conexão ou credenciais inválidas, sugerir modo teste
    if (errorMessage.includes('401') || errorMessage.includes('invalid') || errorMessage.includes('401')) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        `Credenciais inválidas no Avalara. Dica: Use "test" nas credenciais para modo teste local. Erro: ${errorMessage}`
      );
    }

    throw new functions.https.HttpsError(
      'internal',
      `Falha ao autenticar: ${errorMessage}`
    );
  }
});

/**
 * Criar novo Tenant (apenas admin)
 * Cria o documento raiz em /tenants/{tenantId}
 */
export const createTenant = functions.https.onCall(async (request) => {
  try {
    console.log('[createTenant] Iniciando criação de tenant...');
    
    if (!request.auth) {
      console.error('[createTenant] ❌ Usuário não autenticado');
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    console.log('[createTenant] Usuário autenticado:', request.auth.uid);

    // Verificar se é admin (1º tenta custom claims, 2º tenta collection users)
    let isAdmin = false;
    
    // Tentar verificar via custom claims
    if (request.auth.token?.role === 'admin' || request.auth.token?.admin === true) {
      console.log('[createTenant] ✅ Usuário é admin (via custom claims)');
      isAdmin = true;
    } else {
      // Tentar verificar via collection users
      console.log('[createTenant] Verificando role na collection users...');
      try {
        const userDoc = await db.collection('users').doc(request.auth.uid).get();
        const userData = userDoc.data();
        
        if (userData && userData.role === 'admin') {
          console.log('[createTenant] ✅ Usuário é admin (via collection users)');
          isAdmin = true;
        } else {
          console.log('[createTenant] ❌ Usuário não é admin. UserData:', userData);
        }
      } catch (userError) {
        console.error('[createTenant] ⚠️ Erro ao buscar usuário na collection users:', userError);
      }
    }
    
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas administradores podem criar tenants'
      );
    }

    const data = request.data as {
      name: string;
      cnpj?: string;
      cnpjs?: string[];
      description?: string;
      enabledModels?: string[];
    };

    console.log('[createTenant] Dados recebidos:', {
      name: data?.name,
      cnpj: data?.cnpj,
      cnpjs: Array.isArray(data?.cnpjs) ? data.cnpjs.length : 0,
    });

    if (!data?.name) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'name é obrigatório'
      );
    }

    // Gerar tenantId a partir do nome (slug)
    let tenantId = data.name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 50);

    console.log('[createTenant] TenantId base gerado:', tenantId);

    // Verificar se tenant já existe e adicionar sufixo se necessário
    let counter = 1;
    let baseId = tenantId;
    
    while (true) {
      const existingTenant = await db.collection('tenants').doc(tenantId).get();
      if (!existingTenant.exists) {
        console.log('[createTenant] TenantId disponível:', tenantId);
        break;
      }
      counter++;
      tenantId = `${baseId}-${counter}`;
      console.log('[createTenant] TenantId já existe, tentando:', tenantId);
      
      if (counter > 100) {
        throw new functions.https.HttpsError(
          'internal',
          'Não foi possível gerar um ID único para o tenant'
        );
      }
    }

    const normalizedCnpjs = Array.from(
      new Set(
        [
          ...(Array.isArray(data.cnpjs) ? data.cnpjs : []),
          data.cnpj || '',
        ]
          .map((item) => String(item || '').replace(/\D/g, ''))
          .filter(Boolean)
      )
    );

    const primaryCnpj = normalizedCnpjs[0] || null;

    // Criar tenant
    const tenantData = {
      name: data.name,
      cnpj: primaryCnpj,
      cnpjs: normalizedCnpjs,
      description: data.description || '',
      enabledModels: data.enabledModels || ['55', '57'],
      createdBy: request.auth.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    console.log('[createTenant] Salvando tenant:', tenantId);
    await db.collection('tenants').doc(tenantId).set(tenantData);

    console.log(`[createTenant] ✅ Tenant criado com sucesso: ${tenantId}`);

    return {
      success: true,
      message: `✅ Tenant '${data.name}' criado com sucesso`,
      tenantId: tenantId,
      data: {
        ...tenantData,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[createTenant] ❌ Erro ao criar tenant:', errorMessage, error);
    
    // Se já é um HttpsError, re-lançar
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    
    // Caso contrário, criar novo HttpsError
    throw new functions.https.HttpsError(
      'internal',
      `Falha ao criar tenant: ${errorMessage}`
    );
  }
});
