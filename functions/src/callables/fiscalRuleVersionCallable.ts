/**
 * Cloud Functions: Versionamento de Regras Fiscais
 * 
 * Endpoints:
 * - createFiscalRuleVersion: Criar nova versão
 * - activateFiscalRuleVersion: Ativar versão
 * - listFiscalRuleVersions: Listar versões
 * - recordRuleApplication: Registrar aplicação
 * - requestRollback: Solicitar rollback
 * - getFiscalRuleStats: Obter estatísticas
 */

import * as functions from 'firebase-functions';
import { FiscalRuleVersionManager } from '../services/fiscalRuleVersionManager';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess } from '../services/tenantAccess';

const ruleManager = new FiscalRuleVersionManager();

/**
 * Cloud Function: Criar nova versão de regra fiscal
 */
export const createFiscalRuleVersion = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    // Validar permissões (admin)
    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas admins podem criar versões de regras'
      );
    }

    const {
      tenantId,
      modelo,
      version,
      rules,
      description,
      notes
    } = request.data;

    // Validações
    if (!tenantId || !modelo || !version || !rules) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, modelo, version e rules são obrigatórios'
      );
    }

    if (!['55', '57'].includes(modelo)) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'modelo deve ser "55" ou "57"'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    const newVersion = await ruleManager.createRuleVersion(
      tenantId,
      modelo,
      version,
      rules,
      description || `Versão ${version}`,
      request.auth.uid,
      notes
    );

    // Audit logging
    await AuditLogger.log(
      'FISCAL_RULE_VERSION_CREATED',
      request.auth.uid,
      {
        tenantId,
        modelo,
        version,
        description
      },
      request,
      tenantId
    ).catch(err => console.error('Erro ao logar:', err));

    return {
      success: true,
      version: newVersion,
      message: `Versão ${version} criada com sucesso`
    };
  } catch (error) {
    console.error('Erro em createFiscalRuleVersion:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao criar versão: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Ativar versão de regra fiscal
 */
export const activateFiscalRuleVersion = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas admins podem ativar versões de regras'
      );
    }

    const { tenantId, modelo, version } = request.data;

    if (!tenantId || !modelo || !version) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, modelo e version são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    await ruleManager.activateRuleVersion(tenantId, modelo, version, request.auth.uid);

    // Audit logging
    await AuditLogger.log(
      'FISCAL_RULE_VERSION_ACTIVATED',
      request.auth.uid,
      {
        tenantId,
        modelo,
        version
      },
      request,
      tenantId
    ).catch(err => console.error('Erro ao logar:', err));

    return {
      success: true,
      message: `Versão ${version} ativada com sucesso`
    };
  } catch (error) {
    console.error('Erro em activateFiscalRuleVersion:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao ativar versão: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Listar versões de regra fiscal
 */
export const listFiscalRuleVersions = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const { tenantId, modelo } = request.data;

    if (!tenantId || !modelo) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId e modelo são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    const versions = await ruleManager.listVersions(tenantId, modelo);

    return {
      success: true,
      count: versions.length,
      versions,
      modelo
    };
  } catch (error) {
    console.error('Erro em listFiscalRuleVersions:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao listar versões: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Registrar aplicação de regra fiscal
 */
export const recordRuleApplication = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const {
      tenantId,
      integrationId,
      clientId,
      modelo,
      ruleVersion,
      xmlFileName,
      result,
      errorDescription
    } = request.data;

    if (!tenantId || !integrationId || !modelo || !ruleVersion) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, integrationId, modelo e ruleVersion são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    await ruleManager.recordRuleApplication(tenantId, {
      integrationId,
      tenantId,
      clientId,
      modelo,
      ruleVersion,
      appliedAt: new Date(),
      appliedBy: request.auth.uid,
      xmlFileName: xmlFileName || '',
      result: result || 'success',
      errorDescription
    });

    return {
      success: true,
      message: 'Aplicação registrada com sucesso'
    };
  } catch (error) {
    console.error('Erro em recordRuleApplication:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao registrar aplicação: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Solicitar rollback de versão fiscal
 */
export const requestFiscalRollback = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas admins podem solicitar rollback'
      );
    }

    const {
      tenantId,
      integrationId,
      fromVersion,
      toVersion,
      reason,
      requiredApproval
    } = request.data;

    if (!tenantId || !fromVersion || !toVersion) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, fromVersion e toVersion são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    const result = await ruleManager.requestRollback(tenantId, {
      integrationId,
      fromVersion,
      toVersion,
      reason: reason || 'Sem descrição',
      requestedBy: request.auth.uid,
      requiredApproval: requiredApproval || false
    });

    // Audit logging
    await AuditLogger.log(
      'FISCAL_ROLLBACK_REQUESTED',
      request.auth.uid,
      {
        tenantId,
        integrationId,
        fromVersion,
        toVersion,
        reason,
        status: result.status
      },
      request,
      tenantId
    ).catch(err => console.error('Erro ao logar:', err));

    return {
      success: true,
      ...result,
      message: result.status === 'approved' 
        ? 'Rollback executado com sucesso'
        : 'Rollback aguardando aprovação'
    };
  } catch (error) {
    console.error('Erro em requestFiscalRollback:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao solicitar rollback: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Obter estatísticas de versão fiscal
 */
export const getFiscalRuleStats = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const { tenantId, modelo } = request.data;

    if (!tenantId || !modelo) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId e modelo são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    const stats = await ruleManager.getVersionStats(tenantId, modelo);

    return {
      success: true,
      stats,
      modelo
    };
  } catch (error) {
    console.error('Erro em getFiscalRuleStats:', error);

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
 * Cloud Function: Deprecate versão
 */
export const deprecateFiscalRuleVersion = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas admins podem deprecate versões'
      );
    }

    const { tenantId, modelo, version, reason } = request.data;

    if (!tenantId || !modelo || !version) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, modelo e version são obrigatórios'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    await ruleManager.deprecateVersion(
      tenantId,
      modelo,
      version,
      reason || 'Sem motivo especificado',
      request.auth.uid
    );

    // Audit logging
    await AuditLogger.log(
      'FISCAL_RULE_VERSION_DEPRECATED',
      request.auth.uid,
      {
        tenantId,
        modelo,
        version,
        reason
      },
      request,
      tenantId
    ).catch(err => console.error('Erro ao logar:', err));

    return {
      success: true,
      message: `Versão ${version} marcada como deprecated`
    };
  } catch (error) {
    console.error('Erro em deprecateFiscalRuleVersion:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao deprecate versão: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});
