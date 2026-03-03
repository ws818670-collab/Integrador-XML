/**
 * Cloud Function: Buscar logs com filtros otimizados
 * 
 * Expõe as queries do LogQueryService ao frontend
 * Requer autenticação e acesso ao tenant
 */

import * as functions from 'firebase-functions';
import { LogQueryService, LogQueryOptions } from '../services/logQueryService';
import { LogNormalizerService } from '../services/logNormalizerService';
import { requireTenantAccess } from '../services/tenantAccess';

const logQueryService = new LogQueryService();
const logNormalizer = new LogNormalizerService();

export const queryLogs = functions.https.onCall(async (request) => {
  try {
    // Autenticação
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    const { tenantId } = request.data;
    if (!tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    // Verificar acesso ao tenant
    await requireTenantAccess(tenantId, request.auth);

    // Construir opções de query
    const options: LogQueryOptions = {
      tenantId,
      status: request.data.status,
      modelo: request.data.modelo,
      environment: request.data.environment,
      userId: request.data.userId,
      startDate: request.data.startDate ? new Date(request.data.startDate) : undefined,
      endDate: request.data.endDate ? new Date(request.data.endDate) : undefined,
      limit: Math.min(request.data.limit || 50, 500),
      offset: request.data.offset || 0,
      orderBy: request.data.orderBy || 'createdAt',
      orderDirection: request.data.orderDirection || 'desc'
    };

    // Executar query
    const result = await logQueryService.queryLogs(options);

    // Converter docs para objetos simples
    return {
      success: true,
      data: {
        logs: result.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })),
        total: result.total,
        hasMore: result.hasMore,
        pagination: {
          limit: options.limit,
          offset: options.offset,
          lastDocId: result.lastDoc?.id
        }
      }
    };
  } catch (error) {
    console.error('Erro em queryLogs:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao consultar logs: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Obter estatísticas de logs por tenant
 */
export const getLogStats = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    const { tenantId } = request.data;
    if (!tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    // Verificar acesso
    await requireTenantAccess(tenantId, request.auth);

    // Obter stats
    const stats = await logQueryService.getLogStats(tenantId);

    return {
      success: true,
      data: stats
    };
  } catch (error) {
    console.error('Erro em getLogStats:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao obter estatísticas: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Verificar integridade de logs (admin only)
 */
export const checkLogsIntegrity = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Verificar se é admin
    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas admins podem verificar integridade');
    }

    const { tenantId } = request.data;
    if (!tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    // Verificar integridade
    const result = await logNormalizer.checkLogsIntegrity(tenantId);

    // Se houver documentos denormalizados, sugerir migração
    if (result.denormalized > 0) {
      console.warn(`⚠️ ${result.denormalized} documentos denormalizados em ${tenantId}. Considere executar migrateOldLogs.`);
    }

    return {
      success: true,
      data: result
    };
  } catch (error) {
    console.error('Erro em checkLogsIntegrity:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao verificar integridade: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Migrar logs antigos (admin only)
 */
export const migrateOldLogs = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Verificar se é admin
    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas admins podem migrar logs');
    }

    const { tenantId } = request.data;
    if (!tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    console.log(`🔄 Iniciando migração de logs para ${tenantId}`);

    // Executar migração
    const result = await logNormalizer.migrateOldLogs(tenantId);

    console.log(`✅ Migração concluída: ${result.migrated} migrados, ${result.failed} falhados`);

    return {
      success: result.failed === 0,
      data: result
    };
  } catch (error) {
    console.error('Erro em migrateOldLogs:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao migrar logs: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});
