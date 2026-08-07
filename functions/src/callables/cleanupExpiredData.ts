/**
 * Cloud Function: Executar limpeza automática de dados conforme políticas de retenção
 *
 * Gatilho: `onSchedule` (Cloud Functions v2) — o próprio Firebase cria e
 * gerencia o job do Cloud Scheduler no deploy. Não existe URL HTTP pública
 * para esta função: a invocação acontece por um mecanismo interno do GCP
 * com IAM, então não há superfície de ataque nem segredo para gerenciar.
 *
 * - Cron: 0 2 * * * (02:00 UTC diariamente)
 *
 * Para rodar manualmente (ex.: um admin quer forçar limpeza agora), use a
 * callable `manageRetention` com `{ action: 'cleanup' }` — ela chama a
 * mesma lógica (`LifecycleManager.executeRetentionCleanup`) e já é
 * admin-only.
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { LifecycleManager } from '../services/lifecycleManager';
import { AuditLogger } from '../services/auditLogger';

const lifecycleManager = new LifecycleManager();

export const cleanupExpiredData = onSchedule(
  {
    schedule: '0 2 * * *',
    timeZone: 'Etc/UTC',
    region: 'us-central1',
  },
  async () => {
    console.log('🧹 [TRIGGERED] Iniciando limpeza de dados expirados');
    console.log(`Timestamp: ${new Date().toISOString()}`);

    try {
      const result = await lifecycleManager.executeRetentionCleanup();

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
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('❌ Erro ao executar cleanup:', errorMsg);

      await AuditLogger.log(
        'DATA_LIFECYCLE_CLEANUP_ERROR',
        'system',
        {
          error: errorMsg
        },
        undefined, // request
        '_system'
      ).catch(err => console.error('Erro ao logar:', err));

      // Relança para que o Cloud Scheduler/Functions registre a execução como falha
      throw error;
    }
  }
);
