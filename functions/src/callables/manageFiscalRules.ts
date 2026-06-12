import * as functions from 'firebase-functions';
import { FiscalRulesService } from '../services/fiscalRulesService';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess } from '../services/tenantAccess';

type FiscalAction = 'create' | 'activate' | 'deprecate' | 'rollback' | 'list' | 'getActive';

export const manageFiscalRules = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
  }
  if (request.auth.token.role !== 'admin') {
    throw new functions.https.HttpsError(
      'permission-denied',
      'Apenas admins podem gerenciar versões de regras fiscais.'
    );
  }

  const uid = request.auth.uid;
  const {
    action,
    tenantId,
    model,
    versionId,
    version,
    rollbackReason,
  } = request.data as {
    action: FiscalAction;
    tenantId: string;
    model?: '55' | '57';
    versionId?: string;
    version?: string;
    rollbackReason?: string;
  };

  if (!tenantId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório.');
  }

  await requireTenantAccess(tenantId, request.auth);

  switch (action) {
    case 'create': {
      if (!model || !version) {
        throw new functions.https.HttpsError('invalid-argument', 'model e version são obrigatórios para create.');
      }
      const created = await FiscalRulesService.createVersion(tenantId, model, version, uid);
      await AuditLogger.logAdminAction({
        action: 'create-fiscal-rule',
        tenantId,
        performedBy: uid,
        after: { model, version, versionId: created.id },
      });
      return { success: true, version: created };
    }

    case 'activate': {
      if (!model || !versionId) {
        throw new functions.https.HttpsError('invalid-argument', 'model e versionId são obrigatórios para activate.');
      }
      const before = await FiscalRulesService.getActiveVersion(tenantId, model);
      await FiscalRulesService.activateVersion(tenantId, model, versionId);
      await AuditLogger.logAdminAction({
        action: 'activate-fiscal-rule',
        tenantId,
        performedBy: uid,
        before: before ? { versionId: before.id } : undefined,
        after: { model, versionId },
      });
      return { success: true };
    }

    case 'deprecate': {
      if (!model || !versionId) {
        throw new functions.https.HttpsError('invalid-argument', 'model e versionId são obrigatórios para deprecate.');
      }
      await FiscalRulesService.deprecateVersion(tenantId, model, versionId);
      await AuditLogger.logAdminAction({
        action: 'deprecate-fiscal-rule',
        tenantId,
        performedBy: uid,
        after: { model, versionId },
      });
      return { success: true };
    }

    case 'rollback': {
      if (!model || !rollbackReason) {
        throw new functions.https.HttpsError('invalid-argument', 'model e rollbackReason são obrigatórios para rollback.');
      }
      const activeBeforeRollback = await FiscalRulesService.getActiveVersion(tenantId, model);
      await FiscalRulesService.rollback(tenantId, model, rollbackReason);
      await AuditLogger.logAdminAction({
        action: 'rollback-fiscal-rule',
        tenantId,
        performedBy: uid,
        before: activeBeforeRollback ? { versionId: activeBeforeRollback.id } : undefined,
        after: { model, rollbackReason },
      });
      return { success: true };
    }

    case 'list': {
      if (!model) {
        throw new functions.https.HttpsError('invalid-argument', 'model é obrigatório para list.');
      }
      const versions = await FiscalRulesService.listVersions(tenantId, model);
      return { success: true, versions };
    }

    case 'getActive': {
      if (!model) {
        throw new functions.https.HttpsError('invalid-argument', 'model é obrigatório para getActive.');
      }
      const activeVersion = await FiscalRulesService.getActiveVersion(tenantId, model);
      return { success: true, version: activeVersion };
    }

    default: {
      throw new functions.https.HttpsError('invalid-argument', `Ação inválida: ${action}`);
    }
  }
});
