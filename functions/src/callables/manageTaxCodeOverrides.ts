import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import type { TaxCodeOverride } from '../types/taxCodeOverride';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess, tenantDoc, tenantCollection } from '../services/tenantAccess';

type OverrideAction = 'upsert' | 'bulk-import' | 'delete';

export const manageTaxCodeOverrides = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
  }
  if (request.auth.token.role !== 'admin') {
    throw new functions.https.HttpsError(
      'permission-denied',
      'Apenas admins podem gerenciar tax code overrides.'
    );
  }

  const uid = request.auth.uid;
  const { action, tenantId } = request.data as { action: OverrideAction; tenantId: string };

  if (!tenantId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório.');
  }

  await requireTenantAccess(tenantId, request.auth);

  switch (action) {
    case 'upsert': {
      const { originalCode, customCode, description } = request.data as {
        originalCode: string;
        customCode: string;
        description?: string;
      };
      if (!originalCode || !customCode) {
        throw new functions.https.HttpsError('invalid-argument', 'originalCode e customCode são obrigatórios.');
      }
      const ref = tenantDoc(tenantId, 'taxCodeOverrides', originalCode);
      const existing = await ref.get();
      const before = existing.exists ? existing.data() : undefined;

      const data: TaxCodeOverride = {
        originalCode,
        customCode,
        ...(description !== undefined ? { description } : {}),
        updatedAt: admin.firestore.Timestamp.now(),
        updatedBy: uid,
      };
      await ref.set(data);
      await AuditLogger.logAdminAction({
        action: 'upsert-tax-code-override',
        tenantId,
        performedBy: uid,
        ...(before ? { before } : {}),
        after: data as unknown as Record<string, unknown>,
      });
      return { success: true };
    }

    case 'bulk-import': {
      const { overrides } = request.data as {
        overrides: Array<{ originalCode: string; customCode: string; description?: string }>;
      };
      if (!Array.isArray(overrides) || overrides.length === 0) {
        throw new functions.https.HttpsError('invalid-argument', 'overrides deve ser um array não vazio.');
      }

      const existingSnap = await tenantCollection(tenantId, 'taxCodeOverrides').get();
      const existingCodes = new Set(existingSnap.docs.map((doc) => doc.id));

      let created = 0;
      let updated = 0;
      const errors: string[] = [];
      const db = admin.firestore();
      const BATCH_SIZE = 500;

      for (let i = 0; i < overrides.length; i += BATCH_SIZE) {
        const chunk = overrides.slice(i, i + BATCH_SIZE);
        const batch = db.batch();
        let chunkCreated = 0;
        let chunkUpdated = 0;
        for (const item of chunk) {
          if (!item.originalCode || !item.customCode) {
            errors.push(`Item inválido: originalCode e customCode são obrigatórios`);
            continue;
          }
          const ref = tenantDoc(tenantId, 'taxCodeOverrides', item.originalCode);
          const data: TaxCodeOverride = {
            originalCode: item.originalCode,
            customCode: item.customCode,
            ...(item.description !== undefined ? { description: item.description } : {}),
            updatedAt: admin.firestore.Timestamp.now(),
            updatedBy: uid,
          };
          batch.set(ref, data);
          if (existingCodes.has(item.originalCode)) {
            chunkUpdated++;
          } else {
            chunkCreated++;
          }
        }
        try {
          await batch.commit();
          created += chunkCreated;
          updated += chunkUpdated;
          chunk.forEach((item) => existingCodes.add(item.originalCode));
        } catch (e: any) {
          errors.push(`Batch chunk ${Math.floor(i / BATCH_SIZE) + 1}: ${e.message}`);
        }
      }

      await AuditLogger.logAdminAction({
        action: 'bulk-import-tax-code-overrides',
        tenantId,
        performedBy: uid,
        after: { total: overrides.length, created, updated } as Record<string, unknown>,
      });

      return { success: true, total: overrides.length, created, updated, errors };
    }

    case 'delete': {
      const { originalCode } = request.data as { originalCode: string };
      if (!originalCode) {
        throw new functions.https.HttpsError('invalid-argument', 'originalCode é obrigatório para delete.');
      }
      const ref = tenantDoc(tenantId, 'taxCodeOverrides', originalCode);
      const existing = await ref.get();
      if (!existing.exists) {
        throw new functions.https.HttpsError('not-found', `Override não encontrado: ${originalCode}`);
      }
      const before = existing.data();
      await ref.delete();
      await AuditLogger.logAdminAction({
        action: 'delete-tax-code-override',
        tenantId,
        performedBy: uid,
        before: before as Record<string, unknown>,
      });
      return { success: true };
    }

    default: {
      throw new functions.https.HttpsError('invalid-argument', `Ação inválida: ${action}`);
    }
  }
});
