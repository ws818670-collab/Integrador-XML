/**
 * Serviço de Rate Limiting - Previne abuso de recursos
 * Limita upload, processamento e reprocessamento por usuário/tenant
 * 
 * Estratégia:
 * - Contador por ação (upload, process, reprocess)
 * - Limite diferente por ação
 * - Reset automático a cada hora
 * - Armazenamento em Firestore (transação atômica)
 */

import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';

function getDb() {
  return admin.firestore();
}

export interface RateLimitConfig {
  action: 'upload' | 'process' | 'reprocess';
  maxPerHour: number;
  errorCode: string;
  errorMessage: string;
}

export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  upload: {
    action: 'upload',
    maxPerHour: 1000,
    errorCode: 'resource-exhausted',
    errorMessage: 'Limite de upload excedido: máximo 1000 uploads por hora'
  },
  process: {
    action: 'process',
    maxPerHour: 1000,
    errorCode: 'resource-exhausted',
    errorMessage: 'Limite de processamento excedido: máximo 1000 processamentos por hora'
  },
  reprocess: {
    action: 'reprocess',
    maxPerHour: 200,
    errorCode: 'resource-exhausted',
    errorMessage: 'Limite de reprocessamento excedido: máximo 200 reprocessamentos por hora'
  }
};

export class RateLimiter {
  /**
   * Verifica e incrementa contador de rate limit
   * Se exceder limite, lança erro obrigatório
   * 
   * @returns {Promise<number>} Contagem atual após incremento
   * @throws {HttpsError} Se exceder limite
   */
  static async checkAndIncrement(
    userId: string,
    tenantId: string,
    action: 'upload' | 'process' | 'reprocess'
  ): Promise<number> {
    if (process.env.FUNCTIONS_EMULATOR === 'true') {
      console.log(`🧪 Rate limit ignorado no emulador: ${action} por ${userId} (tenant: ${tenantId})`);
      return 0;
    }

    const config = RATE_LIMITS[action];
    if (!config) {
      throw new Error(`Ação desconhecida para rate limit: ${action}`);
    }

    const now = new Date();
    const currentHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours());
    const nextHour = new Date(currentHour.getTime() + 3600000); // +1 hour

    const limitDocId = `${userId}-${tenantId}-${action}`;
    const limitRef = getDb().collection('rate_limits').doc(limitDocId);

    try {
      const result = await getDb().runTransaction(async (tx) => {
        const limitDoc = await tx.get(limitRef);

        // Verificar se documento existe e não está expirado
        if (limitDoc.exists) {
          const data = limitDoc.data() as any;
          const resetAt = data.resetAt?.toDate ? data.resetAt.toDate() : new Date(data.resetAt);

          // Se ainda está na mesma hora, incrementar
          if (resetAt > now) {
            const newCount = data.count + 1;

            // Verificar se vai exceder limite
            if (newCount > config.maxPerHour) {
              return {
                success: false,
                count: newCount,
                exceeded: true
              };
            }

            // Incrementar contador na transação
            tx.update(limitRef, {
              count: newCount,
              lastAccessAt: admin.firestore.Timestamp.now()
            });

            return {
              success: true,
              count: newCount,
              exceeded: false
            };
          }
        }

        // Primeira vez nesta hora ou hora anterior expirou
        tx.set(limitRef, {
          userId,
          tenantId,
          action,
          count: 1,
          resetAt: admin.firestore.Timestamp.fromDate(nextHour),
          createdAt: admin.firestore.Timestamp.now(),
          lastAccessAt: admin.firestore.Timestamp.now()
        });

        return {
          success: true,
          count: 1,
          exceeded: false
        };
      });

      if (result.exceeded) {
        console.warn(
          `⚠️ RATE LIMIT EXCEDIDO: ${action} por ${userId} (tenant: ${tenantId}). ` +
          `Limite: ${config.maxPerHour}/hora, Tentativa: ${result.count}`
        );

        throw new functions.https.HttpsError(
          config.errorCode as any,
          config.errorMessage
        );
      }

      console.log(
        `✅ Rate limit OK: ${action} por ${userId} (${result.count}/${config.maxPerHour})`
      );

      return result.count;
    } catch (error) {
      // Se for HttpsError (rate limit excedido), relançar
      if (error instanceof functions.https.HttpsError) {
        throw error;
      }

      // Qualquer outro erro transação, logar e relançar
      console.error('❌ Erro ao verificar rate limit:', error);
      throw new functions.https.HttpsError(
        'internal',
        'Erro ao verificar limite de requisições'
      );
    }
  }

  /**
   * Reset manual de contador (admin-only)
   * Útil para testes ou casos especiais
   */
  static async resetLimit(
    userId: string,
    tenantId: string,
    action?: 'upload' | 'process' | 'reprocess'
  ): Promise<number> {
    const query = getDb()
      .collection('rate_limits')
      .where('userId', '==', userId)
      .where('tenantId', '==', tenantId);

    const queryWithAction = action
      ? query.where('action', '==', action)
      : query;

    const snapshot = await queryWithAction.get();

    let deleted = 0;
    const batch = getDb().batch();

    snapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
      deleted++;
    });

    await batch.commit();

    console.log(`🔄 Rate limits resetados: ${deleted} documento(s)`);
    return deleted;
  }

  /**
   * Obter status atual do rate limit
   */
  static async getStatus(
    userId: string,
    tenantId: string,
    action?: 'upload' | 'process' | 'reprocess'
  ): Promise<any[]> {
    const query = getDb()
      .collection('rate_limits')
      .where('userId', '==', userId)
      .where('tenantId', '==', tenantId);

    const queryWithAction = action
      ? query.where('action', '==', action)
      : query;

    const snapshot = await queryWithAction.get();

    return snapshot.docs.map((doc) => {
      const data = doc.data();
      const config = RATE_LIMITS[data.action];
      const remaining = Math.max(0, config.maxPerHour - data.count);

      return {
        action: data.action,
        count: data.count,
        limit: config.maxPerHour,
        remaining,
        resetAt: data.resetAt.toDate?.() || new Date(data.resetAt),
        lastAccess: data.lastAccessAt?.toDate?.() || new Date(data.lastAccessAt)
      };
    });
  }

  /**
   * Auditar padrão de uso (anti-abuso)
   * Retorna usuários com muitas tentativas falhadas ou padrão suspeito
   */
  static async auditSuspiciousActivity(
    tenantId: string,
    hoursBack: number = 24
  ): Promise<any[]> {
    const cutoffTime = new Date(Date.now() - hoursBack * 3600000);

    const snapshot = await getDb()
      .collection('rate_limits')
      .where('tenantId', '==', tenantId)
      .where('lastAccessAt', '>', admin.firestore.Timestamp.fromDate(cutoffTime))
      .get();

    const suspicious = snapshot.docs
      .map((doc) => {
        const data = doc.data();
        const config = RATE_LIMITS[data.action];
        const percentageOfLimit = (data.count / config.maxPerHour) * 100;

        return {
          userId: data.userId,
          action: data.action,
          count: data.count,
          limit: config.maxPerHour,
          percentage: Math.round(percentageOfLimit),
          lastAccess: data.lastAccessAt.toDate?.() || new Date(data.lastAccessAt),
          isSuspicious: percentageOfLimit > 80 // >80% = suspicious
        };
      })
      .filter((item) => item.isSuspicious)
      .sort((a, b) => b.percentage - a.percentage);

    return suspicious;
  }
}
