// Utilitário para gerenciar logs de integração no Firestore

import * as admin from 'firebase-admin';
import { IntegrationLog } from '../types';

/**
 * Remove recursivamente todos os campos undefined de um objeto
 * (não apenas ao nível superior)
 */
function removeUndefinedRecursive(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(removeUndefinedRecursive).filter(item => item !== undefined);
  }

  if (typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        cleaned[key] = removeUndefinedRecursive(value);
      }
    }
    return cleaned;
  }

  return obj;
}

export class IntegrationLogManager {
  private db: FirebaseFirestore.Firestore;

  constructor() {
    this.db = admin.firestore();
  }

  private getLogsCollection(tenantId: string) {
    return this.db.collection('tenants').doc(tenantId).collection('integration_logs');
  }

  async createLog(
    tenantId: string,
    fileName: string,
    modelo: string,
    status: IntegrationLog['status'],
    userId: string
  ): Promise<string> {
    const log: Omit<IntegrationLog, 'id'> = {
      fileName,
      modelo,
      status,
      userId,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const docRef = await this.getLogsCollection(tenantId).add(log);
    return docRef.id;
  }

  async updateLog(
    tenantId: string,
    logId: string,
    updates: Partial<IntegrationLog>
  ): Promise<void> {
    // Remover recursivamente todos os valores undefined (inclusive em objetos aninhados)
    const cleanUpdates = removeUndefinedRecursive(updates);
    
    await this.getLogsCollection(tenantId).doc(logId).update({
      ...cleanUpdates,
      updatedAt: new Date()
    });
  }

  async getLogs(
    tenantId: string,
    filters?: {
      status?: string;
      modelo?: string;
      userId?: string;
      environment?: 'sandbox' | 'production';
    }
  ): Promise<IntegrationLog[]> {
    let query: FirebaseFirestore.Query = this.getLogsCollection(tenantId);

    // Aplicar filtros na ordem: userId primeiro (mais seletivo), depois outros
    if (filters?.userId) {
      query = query.where('userId', '==', filters.userId);
      // Se houver userId, ordenar por createdAt (sem filtros adicionais para evitar índice composto)
      const snapshot = await query.orderBy('createdAt', 'desc').limit(100).get();
      
      // Se houver outros filtros, aplicá-los em memória
      let docs = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      } as IntegrationLog));
      
      if (filters?.status) {
        docs = docs.filter(log => log.status === filters.status);
      }
      if (filters?.modelo) {
        docs = docs.filter(log => log.modelo === filters.modelo);
      }
      if (filters?.environment) {
        docs = docs.filter(log => log.environment === filters.environment);
      }
      
      return docs;
    }

    // Se não houver userId, aplicar outros filtros normalmente
    if (filters?.status) {
      query = query.where('status', '==', filters.status);
    }

    if (filters?.modelo) {
      query = query.where('modelo', '==', filters.modelo);
    }

    const snapshot = await query.orderBy('createdAt', 'desc').limit(100).get();

    let docs = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    } as IntegrationLog));

    if (filters?.environment) {
      docs = docs.filter(log => log.environment === filters.environment);
    }

    return docs;
  }
}
