/**
 * Gerenciador de Máquina de Estados para Integrações XML
 * 
 * Estados permitidos:
 * - PENDING: Aguardando processamento (estado inicial)
 * - PROCESSING: Convertendo XML, autenticando com Avalara
 * - SENT: Enviado para Avalara (aguardando resposta)
 * - CONFIRMED: Confirmado (polling bem-sucedido, integração concluída)
 * - FAILED: Falha no processamento (erro terminal)
 * - RETRYING: Tentando novamente (retry/reprocessamento)
 * 
 * Transições válidas:
 * PENDING → PROCESSING
 * PROCESSING → SENT
 * PROCESSING → FAILED
 * SENT → CONFIRMED
 * SENT → FAILED
 * FAILED → RETRYING
 * RETRYING → PROCESSING
 * 
 * Updated: 2026-02-12
 */

import * as admin from 'firebase-admin';
import { tenantDoc, tenantCollection } from './tenantAccess';
import { removeUndefinedRecursive } from '../utils/firestoreUtils';

function getDb() {
  return admin.firestore();
}

function getMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export type IntegrationState = 'PENDING' | 'PROCESSING' | 'SENT' | 'CONFIRMED' | 'FAILED' | 'RETRYING';

export interface StateTransition {
  from: IntegrationState;
  to: IntegrationState;
  timestamp: admin.firestore.Timestamp;
  message?: string;
  error?: string;
  details?: any;
}

export interface IntegrationStateDoc {
  integrationId: string;
  tenantId: string;
  modelo: '55' | '57';
  currentState: IntegrationState;
  previousState?: IntegrationState;
  transitionHistory: StateTransition[];
  createdAt: admin.firestore.Timestamp;
  updatedAt: admin.firestore.Timestamp;
  filePath?: string;
  avalaraId?: string;
  error?: string;
  retryCount: number;
  lastRetryAt?: admin.firestore.Timestamp;
}

export class StateManager {
  /**
   * Transições válidas entre estados
   */
  private static VALID_TRANSITIONS: Record<IntegrationState, IntegrationState[]> = {
    PENDING: ['PROCESSING'],
    PROCESSING: ['SENT', 'FAILED'],
    SENT: ['CONFIRMED', 'FAILED'],
    CONFIRMED: [],
    FAILED: ['RETRYING'],
    RETRYING: ['PROCESSING']
  };

  /**
   * Cria documento de estado inicial (PENDING)
   */
  static async createIntegrationState(
    tenantId: string,
    integrationId: string,
    modelo: '55' | '57',
    filePath?: string
  ): Promise<void> {
    try {
      const now = admin.firestore.Timestamp.now();

      const stateDoc: IntegrationStateDoc = {
        integrationId,
        tenantId,
        modelo,
        currentState: 'PENDING',
        transitionHistory: [
          {
            from: 'PENDING',
            to: 'PENDING',
            timestamp: now,
            message: 'Estado inicial criado'
          }
        ],
        createdAt: now,
        updatedAt: now,
        filePath,
        retryCount: 0
      };

      await tenantDoc(tenantId, 'integration_states', integrationId).set(
        stateDoc,
        { merge: false }
      );
      void StateManager.incrementConsumptionStat(tenantId, { total: true });
    } catch (error) {
      console.error('Erro ao criar estado de integração:', error);
      // Não lançar erro - state tracking é nice-to-have
    }
  }

  /**
   * Transiciona para um novo estado
   * @returns true se transição foi bem-sucedida, false se inválida
   */
  static async transitionState(
    tenantId: string,
    integrationId: string,
    toState: IntegrationState,
    message?: string,
    details?: any
  ): Promise<boolean> {
    try {
      const db = getDb();
      const stateRef = tenantDoc(tenantId, 'integration_states', integrationId);
      const stateDoc = await stateRef.get();

      if (!stateDoc.exists) {
        console.warn(`Estado não encontrado para integração ${integrationId}`);
        return false;
      }

      const currentData = stateDoc.data() as IntegrationStateDoc;
      const fromState = currentData.currentState;

      // Validar transição
      if (!this.isValidTransition(fromState, toState)) {
        console.warn(
          `Transição inválida: ${fromState} → ${toState}. Transições válidas: ${this.VALID_TRANSITIONS[fromState].join(', ')}`
        );
        return false;
      }

      // Executar transição
      const now = admin.firestore.Timestamp.now();
      const newTransition: StateTransition = {
        from: fromState,
        to: toState,
        timestamp: now,
        ...(message ? { message } : {}),
        ...(details !== undefined ? { details: removeUndefinedRecursive(details) } : {})
      };

      await stateRef.update({
        currentState: toState,
        previousState: fromState,
        transitionHistory: admin.firestore.FieldValue.arrayUnion(newTransition),
        updatedAt: now
      });

      if (toState === 'CONFIRMED') {
        const modeloField = currentData.modelo === '57' ? 'modelo57' : 'modelo55';
        void StateManager.incrementConsumptionStat(tenantId, { confirmed: true, [modeloField]: true });
      } else if (toState === 'FAILED') {
        void StateManager.incrementConsumptionStat(tenantId, { failed: true });
      }

      return true;
    } catch (error) {
      console.error('Erro ao fazer transição de estado:', error);
      return false;
    }
  }

  /**
   * Transição com erro
   */
  static async transitionWithError(
    tenantId: string,
    integrationId: string,
    toState: IntegrationState,
    errorMessage: string,
    details?: any
  ): Promise<boolean> {
    try {
      const db = getDb();
      const stateRef = tenantDoc(tenantId, 'integration_states', integrationId);
      const stateDoc = await stateRef.get();

      if (!stateDoc.exists) {
        console.warn(`Estado não encontrado para integração ${integrationId}`);
        return false;
      }

      const currentData = stateDoc.data() as IntegrationStateDoc;
      const fromState = currentData.currentState;

      // Validar transição
      if (!this.isValidTransition(fromState, toState)) {
        console.warn(
          `Transição inválida: ${fromState} → ${toState}`
        );
        return false;
      }

      // Executar transição com erro
      const now = admin.firestore.Timestamp.now();
      const newTransition: StateTransition = {
        from: fromState,
        to: toState,
        timestamp: now,
        error: errorMessage,
        ...(details !== undefined ? { details: removeUndefinedRecursive(details) } : {})
      };

      await stateRef.update({
        currentState: toState,
        previousState: fromState,
        transitionHistory: admin.firestore.FieldValue.arrayUnion(newTransition),
        error: errorMessage,
        updatedAt: now
      });

      void StateManager.incrementConsumptionStat(tenantId, { failed: true });

      return true;
    } catch (error) {
      console.error('Erro ao fazer transição com erro:', error);
      return false;
    }
  }

  /**
   * Obtém estado atual
   */
  static async getState(
    tenantId: string,
    integrationId: string
  ): Promise<IntegrationStateDoc | null> {
    try {
      const stateDoc = await tenantDoc(tenantId, 'integration_states', integrationId).get();
      return stateDoc.exists ? (stateDoc.data() as IntegrationStateDoc) : null;
    } catch (error) {
      console.error('Erro ao obter estado:', error);
      return null;
    }
  }

  /**
   * Lista estados de uma integração (histórico)
   */
  static async getStateHistory(
    tenantId: string,
    integrationId: string
  ): Promise<StateTransition[]> {
    try {
      const stateDoc = await this.getState(tenantId, integrationId);
      return stateDoc?.transitionHistory || [];
    } catch (error) {
      console.error('Erro ao obter histórico de estados:', error);
      return [];
    }
  }

  /**
   * Incrementa retry count
   */
  static async incrementRetryCount(
    tenantId: string,
    integrationId: string
  ): Promise<void> {
    try {
      const now = admin.firestore.Timestamp.now();
      await tenantDoc(tenantId, 'integration_states', integrationId).update({
        retryCount: admin.firestore.FieldValue.increment(1),
        lastRetryAt: now
      });
    } catch (error) {
      console.error('Erro ao incrementar retry count:', error);
      // Não lançar erro
    }
  }

  /**
   * Atualiza Avalara ID (quando recebe resposta)
   */
  static async setAvalaraId(
    tenantId: string,
    integrationId: string,
    avalaraId: string
  ): Promise<void> {
    try {
      await tenantDoc(tenantId, 'integration_states', integrationId).update({
        avalaraId,
        updatedAt: admin.firestore.Timestamp.now()
      });
    } catch (error) {
      console.error('Erro ao definir Avalara ID:', error);
      // Não lançar erro
    }
  }

  /**
   * Incrementa contadores mensais em consumption_stats/{YYYY-MM}.
   * Fire-and-forget: erros são logados mas nunca relançados.
   */
  private static async incrementConsumptionStat(
    tenantId: string,
    fields: Partial<Record<'total' | 'confirmed' | 'failed' | 'modelo55' | 'modelo57', true>>
  ): Promise<void> {
    try {
      const monthKey = getMonthKey();
      const now = new Date();
      const inc = admin.firestore.FieldValue.increment(1);
      const updates: Record<string, unknown> = {
        tenantId,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        updatedAt: admin.firestore.Timestamp.now(),
      };
      for (const f of Object.keys(fields)) {
        updates[f] = inc;
      }
      await tenantDoc(tenantId, 'consumption_stats', monthKey).set(updates, { merge: true });
    } catch (err) {
      console.error('[ConsumptionStats] incremento falhou:', err);
    }
  }

  /**
   * Valida se transição é permitida
   */
  private static isValidTransition(
    fromState: IntegrationState,
    toState: IntegrationState
  ): boolean {
    if (fromState === toState) {
      return false; // Não permite ficar no mesmo estado
    }
    return this.VALID_TRANSITIONS[fromState].includes(toState);
  }

  /**
   * Limpa estados antigos (opcional, para limpeza manual)
   */
  static async cleanupOldStates(
    tenantId: string,
    daysOld: number = 90
  ): Promise<number> {
    try {
      const db = getDb();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);
      const cutoffTimestamp = admin.firestore.Timestamp.fromDate(cutoffDate);

      const snapshot = await tenantCollection(tenantId, 'integration_states')
        .where('createdAt', '<', cutoffTimestamp)
        .where('currentState', 'in', ['CONFIRMED', 'FAILED'])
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
      console.error('Erro ao limpar estados antigos:', error);
      return 0;
    }
  }

  /**
   * Consulta estados por status (útil para monitoring)
   */
  static async getStatesByStatus(
    tenantId: string,
    status: IntegrationState,
    limit: number = 100
  ): Promise<IntegrationStateDoc[]> {
    try {
      const snapshot = await tenantCollection(tenantId, 'integration_states')
        .where('currentState', '==', status)
        .orderBy('updatedAt', 'desc')
        .limit(limit)
        .get();

      return snapshot.docs.map((doc) => doc.data() as IntegrationStateDoc);
    } catch (error) {
      console.error('Erro ao consultar estados:', error);
      return [];
    }
  }
}
