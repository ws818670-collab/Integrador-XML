import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { AuditLogger } from '../services/auditLogger';
import { requireAdmin } from '../services/tenantAccess';

export const deleteUser = functions.https.onCall(async (request) => {
  const callerUid = await requireAdmin(request.auth);

  const { uid } = request.data as { uid?: unknown };
  if (!uid || typeof uid !== 'string' || !uid.trim()) {
    throw new functions.https.HttpsError('invalid-argument', 'uid é obrigatório');
  }
  if (uid === callerUid) {
    throw new functions.https.HttpsError('failed-precondition', 'Você não pode excluir sua própria conta');
  }

  const db = admin.firestore();

  // Busca dados do usuário antes de excluir (para o audit log)
  let userEmail = uid;
  let userName = uid;
  try {
    const userRecord = await admin.auth().getUser(uid);
    userEmail = userRecord.email ?? uid;
    userName = userRecord.displayName ?? userEmail;
  } catch {
    // usuário pode não existir no Auth mas ainda estar no Firestore
  }

  // Registra no audit log ANTES de excluir
  try {
    await AuditLogger.log(
      'DELETE_USER',
      callerUid,
      { targetUid: uid, targetEmail: userEmail, targetName: userName }
    );
  } catch {
    // não impede a exclusão
  }

  // Revoga refresh tokens ANTES de excluir. Um ID token já emitido continua
  // criptograficamente válido até expirar (até 1h) porque a verificação padrão
  // de `request.auth` nas callables não checa revogação — sem isto, um admin
  // recém-excluído continuaria conseguindo chamar funções admin-only durante
  // essa janela.
  try {
    await admin.auth().revokeRefreshTokens(uid);
  } catch {
    // Usuário pode já não existir no Auth — segue para a exclusão normalmente
  }

  // Exclui o documento do Firestore
  await db.collection('users').doc(uid).delete();

  // Exclui a conta do Firebase Auth
  try {
    await admin.auth().deleteUser(uid);
  } catch (err: any) {
    // Se o usuário já não existia no Auth, ignora
    if (err?.code !== 'auth/user-not-found') throw err;
  }

  return { success: true, deletedEmail: userEmail };
});
