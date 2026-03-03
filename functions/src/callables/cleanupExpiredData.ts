/**
 * Cloud Function: Executar limpeza automática de dados conforme políticas de retenção
 * 
 * Agendado via Cloud Scheduler externo (Cloud Console):
 * - Cron: 0 2 * * * (02:00 UTC diariamente)
 * - URL: https://us-central1-integrador-xml.cloudfunctions.net/cleanupExpiredData
 * - Auth: OIDC token
 * 
 * Ou usar: firebase functions:call cleanupExpiredData
 */

import * as functions from 'firebase-functions';
import { LifecycleManager } from '../services/lifecycleManager';
import { AuditLogger } from '../services/auditLogger';

const lifecycleManager = new LifecycleManager();

export const cleanupExpiredData = functions.https.onRequest(async (req, res) => {
  console.log('🧹 [TRIGGERED] Iniciando limpeza de dados expirados');
  console.log(`Timestamp: ${new Date().toISOString()}`);

  try {
    // Executar cleanup
    const result = await lifecycleManager.executeRetentionCleanup();

    // Log de auditoria
    await AuditLogger.log(
      'DATA_LIFECYCLE_CLEANUP',
      'system',
      {
        docsDeleted: result.docsDeleted,
        success: result.success,
        errorsCount: result.errors.length,
        errors: result.errors.slice(0, 10) // Primeiros 10 erros
      },
      undefined, // request
      '_system'
    ).catch(err => console.error('Erro ao logar:', err));

    console.log(`✅ Cleanup concluído: ${result.docsDeleted} itens deletados`);

    if (result.errors.length > 0) {
      console.warn(`⚠️ ${result.errors.length} erros durante cleanup:`, result.errors);
    }

    res.status(200).json({
      success: result.success,
      deleted: result.docsDeleted,
      errors: result.errors.slice(0, 10),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('❌ Erro ao executar cleanup:', errorMsg);

    // Log de erro
    await AuditLogger.log(
      'DATA_LIFECYCLE_CLEANUP_ERROR',
      'system',
      {
        error: errorMsg
      },
      undefined, // request
      '_system'
    ).catch(err => console.error('Erro ao logar:', err));

    res.status(500).json({
      success: false,
      error: errorMsg,
      timestamp: new Date().toISOString()
    });
  }
});
