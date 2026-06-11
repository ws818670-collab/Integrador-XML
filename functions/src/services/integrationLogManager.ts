import * as admin from 'firebase-admin';
import { IntegrationLog } from '../types';
import { removeUndefinedRecursive } from '../utils/firestoreUtils';
import { tenantCollection, tenantDoc } from './tenantAccess';

export class IntegrationLogManager {
  async createLog(
    tenantId: string,
    fileName: string,
    modelo: string,
    status: IntegrationLog['status'],
    userId: string,
    extra?: Partial<Pick<IntegrationLog,
      'xmlHash' | 'xmlStoragePath' | 'mappingRuleVersion' | 'expiresAt' | 'retryCount' | 'environment'
    >>
  ): Promise<string> {
    const now = admin.firestore.Timestamp.now();

    const log: Record<string, unknown> = {
      // Campos canônicos
      tenantId,
      model: modelo as '55' | '57',
      xmlFileName: fileName,
      xmlStoragePath: extra?.xmlStoragePath ?? fileName,
      uploadedBy: userId,
      mappingRuleVersion: extra?.mappingRuleVersion ?? null,
      xmlHash: extra?.xmlHash ?? null,
      retryCount: extra?.retryCount ?? 0,
      expiresAt: extra?.expiresAt ?? null,
      // Campos legados (backward compat)
      fileName,
      modelo,
      userId,
      status,
      environment: extra?.environment ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const docRef = await tenantCollection(tenantId, 'integration_logs').add(
      removeUndefinedRecursive(log)
    );
    return docRef.id;
  }

  async updateLog(
    tenantId: string,
    logId: string,
    updates: Partial<IntegrationLog>
  ): Promise<void> {
    const cleanUpdates = removeUndefinedRecursive(updates);
    await tenantDoc(tenantId, 'integration_logs', logId).update({
      ...cleanUpdates,
      updatedAt: admin.firestore.Timestamp.now(),
    });
  }

  async getLogs(
    tenantId: string,
    filters?: {
      status?: string;
      modelo?: string;
      userId?: string;
      environment?: 'sandbox' | 'production';
      limit?: number;
    }
  ): Promise<IntegrationLog[]> {
    let query: FirebaseFirestore.Query = tenantCollection(tenantId, 'integration_logs');
    const limit = Math.max(1, Math.min(filters?.limit ?? 100, 5000));

    if (filters?.userId) {
      query = query.where('userId', '==', filters.userId);
      const snapshot = await query.orderBy('createdAt', 'desc').limit(limit).get();

      let docs = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      } as IntegrationLog));

      if (filters?.status) docs = docs.filter((l) => l.status === filters.status);
      if (filters?.modelo) docs = docs.filter((l) => l.modelo === filters.modelo);
      if (filters?.environment) docs = docs.filter((l) => l.environment === filters.environment);

      return docs;
    }

    if (filters?.status) query = query.where('status', '==', filters.status);
    if (filters?.modelo) query = query.where('modelo', '==', filters.modelo);

    const snapshot = await query.orderBy('createdAt', 'desc').limit(limit).get();

    let docs = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    } as IntegrationLog));

    if (filters?.environment) docs = docs.filter((l) => l.environment === filters.environment);

    return docs;
  }
}
