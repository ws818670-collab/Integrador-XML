/**
 * Gerenciador de Idempotência para Integrações
 * 
 * Evita processamento duplicado de XMLs:
 * - Calcula hash do (XML + tenantId + modelo)
 * - Verifica se já foi processado
 * - Retorna resultado anterior se idempotente
 * - Registra tentativas de reprocessamento
 * 
 * Updated: 2026-02-12
 */

import * as admin from 'firebase-admin';
import crypto from 'crypto';
import { tenantCollection, tenantDoc } from './tenantAccess';

// Lazy initialization - Não chamar admin.firestore() no escopo de módulo
function getDb() {
  return admin.firestore();
}

export interface IdempotencyKey {
  hash: string;
  xmlHash: string;
  tenantId: string;
  modelo: '55' | '57';
  status: 'success' | 'error';
  result?: any;
  error?: string;
  createdAt: admin.firestore.Timestamp;
  expiresAt: admin.firestore.Timestamp;
  retryCount: number;
  lastRetryAt?: admin.firestore.Timestamp;
}

export class IdempotencyManager {
  /**
   * Calcula hash SHA256 do XML + tenantId + modelo
   */
  static calculateHash(xmlContent: string, tenantId: string, modelo: string): string {
    const combined = `${xmlContent}|${tenantId}|${modelo}`;
    return crypto.createHash('sha256').update(combined).digest('hex');
  }

  /**
   * Verifica se uma integração já foi processada
   * @returns { success: true, existing: IdempotencyKey } se encontrado
   * @returns { success: false } se não encontrado ou expirado
   */
  static async checkIdempotency(
    tenantId: string,
    hash: string
  ): Promise<{ found: boolean; data?: IdempotencyKey }> {
    try {
      const keyRef = tenantDoc(tenantId, 'idempotency_keys', hash);
      const keyDoc = await keyRef.get();

      if (!keyDoc.exists) {
        return { found: false };
      }

      const key = keyDoc.data() as IdempotencyKey;

      // Verificar se expirou (TTL 30 dias)
      if (key.expiresAt && new Date(key.expiresAt.toDate()) < new Date()) {
        // Deletar chave expirada
        await keyRef.delete();
        return { found: false };
      }

      return { found: true, data: key };
    } catch (error) {
      console.error('Erro ao verificar idempotência:', error);
      return { found: false };
    }
  }

  /**
   * Registra uma integração bem-sucedida
   */
  static async saveSuccess(
    tenantId: string,
    hash: string,
    xmlContent: string,
    modelo: string,
    result: any
  ): Promise<void> {
    try {
      const xmlHash = this.calculateHash(xmlContent, tenantId, modelo);
      const now = admin.firestore.Timestamp.now();
      const expiresIn30Days = new Date(now.toDate());
      expiresIn30Days.setDate(expiresIn30Days.getDate() + 30);

      const idempotencyKey: IdempotencyKey = {
        hash,
        xmlHash,
        tenantId,
        modelo: modelo as '55' | '57',
        status: 'success',
        result,
        createdAt: now,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresIn30Days),
        retryCount: 0
      };

      await tenantDoc(tenantId, 'idempotency_keys', hash).set(
        idempotencyKey,
        { merge: false }
      );
    } catch (error) {
      console.error('Erro ao salvar idempotência de sucesso:', error);
      // Não lançar erro - idempotência é nice-to-have, não crítico
    }
  }

  /**
   * Registra uma integração com erro
   */
  static async saveError(
    tenantId: string,
    hash: string,
    xmlContent: string,
    modelo: string,
    errorMessage: string
  ): Promise<void> {
    try {
      const xmlHash = this.calculateHash(xmlContent, tenantId, modelo);
      const now = admin.firestore.Timestamp.now();
      const expiresIn30Days = new Date(now.toDate());
      expiresIn30Days.setDate(expiresIn30Days.getDate() + 30);

      const idempotencyKey: IdempotencyKey = {
        hash,
        xmlHash,
        tenantId,
        modelo: modelo as '55' | '57',
        status: 'error',
        error: errorMessage,
        createdAt: now,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresIn30Days),
        retryCount: 0
      };

      await tenantDoc(tenantId, 'idempotency_keys', hash).set(
        idempotencyKey,
        { merge: false }
      );
    } catch (error) {
      console.error('Erro ao salvar idempotência de erro:', error);
      // Não lançar erro - idempotência é nice-to-have, não crítico
    }
  }

  /**
   * Incrementa contador de tentativas de reprocessamento
   */
  static async incrementRetryCount(
    tenantId: string,
    hash: string
  ): Promise<void> {
    try {
      const keyRef = tenantDoc(tenantId, 'idempotency_keys', hash);
      await keyRef.update({
        retryCount: admin.firestore.FieldValue.increment(1),
        lastRetryAt: admin.firestore.Timestamp.now()
      });
    } catch (error) {
      console.error('Erro ao incrementar retry count:', error);
      // Não lançar erro
    }
  }

  /**
   * Limpa chaves expiradas (pode ser chamado por cleanup job)
   */
  static async cleanupExpired(tenantId: string): Promise<number> {
    try {
      const db = getDb();
      const now = admin.firestore.Timestamp.now();
      const snapshot = await tenantCollection(tenantId, 'idempotency_keys')
        .where('expiresAt', '<', now)
        .get();

      const batch = db.batch();
      let count = 0;

      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
        count++;
      });

      if (count > 0) {
        await batch.commit();
      }

      return count;
    } catch (error) {
      console.error('Erro ao limpar chaves expiradas:', error);
      return 0;
    }
  }

  /**
   * Deleta uma chave específica (para retry/revert)
   */
  static async deleteKey(tenantId: string, hash: string): Promise<void> {
    try {
      await tenantDoc(tenantId, 'idempotency_keys', hash).delete();
    } catch (error) {
      console.error('Erro ao deletar chave de idempotência:', error);
      // Não lançar erro
    }
  }
}
