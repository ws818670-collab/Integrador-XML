import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { Timestamp } from 'firebase-admin/firestore';
import { AuditLogger } from '../services/auditLogger';

const getDb = () => admin.firestore();
const getAuth = () => admin.auth();

/**
 * Cloud Function para criar usuários de forma segura (sem fazer login automático)
 * Apenas admins podem chamar essa função
 */
export const createUserSecurely = functions.https.onCall(async (request) => {
  try {
    // Verificar autenticação
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    // Verificar se o usuário é admin
    const isAdmin = request.auth.token?.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas administradores podem criar usuários'
      );
    }

    // Extrair dados do request
    const { email, password, name, role = 'user', clientIds = [] } = request.data as {
      email: string;
      password: string;
      name: string;
      role?: 'admin' | 'user';
      clientIds?: string[];
    };

    // Validar dados de entrada
    if (!email || !password || !name) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Email, senha e nome são obrigatórios'
      );
    }

    if (password.length < 6) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'A senha deve ter pelo menos 6 caracteres'
      );
    }

    // Criar usuário no Firebase Auth (NÃO faz login automático quando feito via Admin SDK)
    const userRecord = await getAuth().createUser({
      email,
      password,
      displayName: name,
    });

    // Definir custom claim 'role' no Firebase Auth (necessário para Firestore Rules)
    await getAuth().setCustomUserClaims(userRecord.uid, { role });

    // Criar perfil no Firestore
    await getDb().collection('users').doc(userRecord.uid).set({
      email,
      name,
      role,
      groupIds: [],
      clientIds: Array.isArray(clientIds) ? clientIds : [],
      allowedClientIds: Array.isArray(clientIds) ? clientIds : [],
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    // 📋 Registrar auditoria
    await AuditLogger.logUserCreated(
      request.auth.uid,
      email,
      role,
      Array.isArray(clientIds) ? clientIds : [],
      request
    );
    await AuditLogger.logAdminAction({
      action: 'create-user',
      tenantId: '',
      performedBy: request.auth.uid,
      after: { email, role, clientIds: Array.isArray(clientIds) ? clientIds : [], uid: userRecord.uid },
    });

    console.log(`✅ Usuário criado com sucesso: ${email} (${userRecord.uid}) - Role: ${role}`);

    return {
      success: true,
      uid: userRecord.uid,
      email: userRecord.email,
      message: `Usuário ${email} criado com sucesso!`,
    };
  } catch (error) {
    console.error('❌ Erro ao criar usuário:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';

    // Mapear erros comuns do Firebase Auth
    if (errorMessage.includes('email-already-exists')) {
      throw new functions.https.HttpsError(
        'already-exists',
        'Este email já está registrado'
      );
    }

    if (errorMessage.includes('invalid-email')) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Email inválido'
      );
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao criar usuário: ${errorMessage}`
    );
  }
});
