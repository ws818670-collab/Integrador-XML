import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { requireTenantAccess } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

const getDb = () => admin.firestore();

/**
 * Atualiza dados básicos de um tenant existente.
 * Apenas admins podem executar esta operação.
 */
export const updateTenant = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Verificar se é admin (custom claims → fallback para collection users)
    let isAdmin = false;
    if (request.auth.token?.role === 'admin' || request.auth.token?.admin === true) {
      isAdmin = true;
    } else {
      try {
        const userDoc = await getDb().collection('users').doc(request.auth.uid).get();
        const userData = userDoc.data();
        if (userData && userData.role === 'admin') {
          isAdmin = true;
        }
      } catch (userError) {
        console.error('[updateTenant] ⚠️ Erro ao buscar usuário:', userError);
        throw new functions.https.HttpsError('internal', 'Erro ao verificar permissões');
      }
    }

    if (!isAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas administradores podem atualizar tenants');
    }

    const data = request.data as {
      tenantId: string;
      name?: string;
      cnpj?: string;
      description?: string;
      enabledModels?: string[];
    };

    if (!data?.tenantId || typeof data.tenantId !== 'string') {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
    }

    if (!isAdmin) {
      await requireTenantAccess(data.tenantId, request.auth);
    }

    // Ler documento atual para audit log (before)
    const tenantRef = getDb().collection('tenants').doc(data.tenantId);
    const tenantSnap = await tenantRef.get();

    if (!tenantSnap.exists) {
      throw new functions.https.HttpsError('not-found', `Tenant ${data.tenantId} não encontrado`);
    }

    const before = tenantSnap.data();

    // Montar objeto de update — apenas campos fornecidos
    const updateData: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.cnpj !== undefined) updateData.cnpj = data.cnpj.replace(/\D/g, '') || null;
    if (data.description !== undefined) updateData.description = data.description.trim();
    if (data.enabledModels !== undefined) updateData.enabledModels = data.enabledModels;

    if (Object.keys(updateData).length === 1) {
      throw new functions.https.HttpsError('invalid-argument', 'Nenhum campo para atualizar');
    }

    await tenantRef.update(updateData);

    await AuditLogger.logAdminAction({
      action: 'update-tenant',
      tenantId: data.tenantId,
      performedBy: request.auth.uid,
      before: before as Record<string, unknown>,
      after: updateData as Record<string, unknown>,
    });

    console.log(`[updateTenant] ✅ Tenant ${data.tenantId} atualizado por ${request.auth.uid}`);

    return { success: true, message: `Tenant ${data.tenantId} atualizado com sucesso` };
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('[updateTenant] ❌ Erro:', message, error);
    throw new functions.https.HttpsError('internal', message);
  }
});
