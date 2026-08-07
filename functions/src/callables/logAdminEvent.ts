/**
 * Callable dedicada para registrar auditoria de ações administrativas feitas
 * diretamente do frontend contra o Firestore (gestão de grupos e vínculos
 * cliente-usuário) — essas escritas já são corretamente restritas a admin
 * pelas Firestore Rules, mas antes tentavam logar em `/audit_logs` a partir
 * do próprio cliente, o que a regra bloqueia silenciosamente (nenhuma
 * auditoria era gravada). Aqui a gravação acontece via Admin SDK, que
 * ignora as rules, fechando a lacuna de rastreabilidade.
 */

import * as functions from 'firebase-functions';
import { requireAdmin } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

const ALLOWED_ACTIONS = new Set([
  'create-group',
  'update-group',
  'delete-group',
  'add-user-to-group',
  'remove-user-from-group',
  'add-client-to-group',
  'remove-client-from-group',
]);

export const logAdminEvent = functions.https.onCall(async (request) => {
  const callerUid = await requireAdmin(request.auth);

  const { action, details } = request.data as {
    action?: string;
    details?: { before?: unknown; after?: unknown; [key: string]: unknown };
  };

  if (!action || !ALLOWED_ACTIONS.has(action)) {
    throw new functions.https.HttpsError('invalid-argument', `action inválida: ${action}`);
  }

  await AuditLogger.log(action, callerUid, details || {}, request);

  return { success: true };
});
