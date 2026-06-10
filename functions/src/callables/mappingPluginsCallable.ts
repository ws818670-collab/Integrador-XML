/**
 * Cloud Function: Executar mapeamento com sistema de plugins
 * 
 * Replaces old conditional-based mapping com novo sistema plugin-based
 */

import * as functions from 'firebase-functions';
import { MappingPluginManager, defaultPluginManager } from '../services/mappingPluginManager';
import { MappingContext } from '../services/mappingPlugin';
import {
  NormalizationPlugin,
  ClientSpecificPlugin,
  ComplianceValidationPlugin,
  NFe55MappingPlugin,
  CTe57MappingPlugin,
  ExternalDataEnrichmentPlugin
} from '../services/mappingPlugins';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess } from '../services/tenantAccess';

// Inicializar plugins padrão
function initializeDefaultPlugins(manager: MappingPluginManager) {
  try {
    manager.register(new NormalizationPlugin());
    manager.register(new ComplianceValidationPlugin());
    manager.register(new NFe55MappingPlugin());
    manager.register(new CTe57MappingPlugin());
    manager.register(new ClientSpecificPlugin());
    manager.register(new ExternalDataEnrichmentPlugin());

    console.log('✅ Plugins padrão inicializados');
  } catch (error) {
    console.error('❌ Erro ao inicializar plugins:', error);
  }
}

// Inicializar na primeira execução
let initialized = false;
function ensureInitialized() {
  if (!initialized) {
    initializeDefaultPlugins(defaultPluginManager);
    initialized = true;
  }
}

/**
 * Cloud Function: Aplicar mapeamento com plugins
 */
export const applyMappingWithPlugins = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Garantir plugins inicializados
    ensureInitialized();

    // Extrair dados da request
    const { tenantId, clientId, modelo, environment, xmlData } = request.data;

    // Validar inputs
    if (!tenantId || !clientId || !modelo || !environment || !xmlData) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId, clientId, modelo, environment e xmlData são obrigatórios'
      );
    }

    // Verificar acesso ao tenant antes de qualquer operação de dados
    await requireTenantAccess(tenantId, request.auth);

    // Criar contexto
    const context: MappingContext = {
      tenantId,
      clientId,
      modelo: modelo as '55' | '57',
      environment: environment as 'sandbox' | 'production',
      xmlData
    };

    console.log(`🔄 Aplicando mapeamento para ${tenantId}/${clientId} (modelo ${modelo})`);

    // Executar plugins
    const result = await defaultPluginManager.execute(context, {
      stopOnError: false,
      timeout: 30000
    });

    // Log de auditoria
    await AuditLogger.log(
      'MAPPING_APPLIED',
      request.auth.uid,
      {
        clientId,
        modelo,
        environment,
        pluginsExecuted: result.executions.map(e => e.plugin),
        success: result.success,
        duration: result.totalDuration
      },
      request,
      tenantId
    ).catch(err => console.error('Erro ao logar:', err));

    return {
      success: result.success,
      data: result.final.data,
      appliedRules: result.final.appliedRules,
      warnings: result.final.warnings,
      executions: result.executions.map(e => ({
        plugin: e.plugin,
        success: e.result.success,
        duration: e.duration,
        error: e.error
      })),
      totalDuration: result.totalDuration
    };
  } catch (error) {
    console.error('Erro em applyMappingWithPlugins:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao aplicar mapeamento: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Listar plugins registrados
 */
export const listMappingPlugins = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    ensureInitialized();

    const plugins = defaultPluginManager.listPlugins();

    return {
      success: true,
      plugins,
      count: plugins.length
    };
  } catch (error) {
    console.error('Erro em listMappingPlugins:', error);

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao listar plugins: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});

/**
 * Cloud Function: Validar integridade dos plugins
 */
export const validateMappingPlugins = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Verificar se é admin
    const isAdmin = request.auth?.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas admins podem validar plugins'
      );
    }

    ensureInitialized();

    const validation = defaultPluginManager.validate();

    return {
      success: validation.valid,
      errors: validation.errors,
      warnings: validation.warnings
    };
  } catch (error) {
    console.error('Erro em validateMappingPlugins:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao validar plugins: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});
