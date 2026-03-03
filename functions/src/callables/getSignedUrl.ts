import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { requireTenantAccess } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

/**
 * Retorna o conteúdo do arquivo JSON do Storage
 * Valida acesso ao tenant se path incluir tenantId
 */
export const getSignedUrl = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const { filePath } = request.data as { filePath: string };

    if (!filePath) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'filePath é obrigatório'
      );
    }

    // Extrair tenantId do path se formato: {tenantId}/nfe-55/...
    const pathParts = filePath.split('/');
    let tenantId: string | null = null;
    
    if (pathParts.length >= 3 && (pathParts[1] === 'nfe-55' || pathParts[1] === 'nfe-57')) {
      // Formato tenant-scoped: {tenantId}/nfe-55/arquivo.xml
      tenantId = pathParts[0];
    }

    // Se tenantId detectado, validar acesso
    if (tenantId) {
      await requireTenantAccess(tenantId, request.auth);
    } else {
      // Legacy path sem tenant: apenas admin
      const isAdmin = request.auth.token?.role === 'admin';
      if (!isAdmin) {
        throw new functions.https.HttpsError(
          'permission-denied',
          'Acesso negado: apenas admins podem acessar arquivos legados'
        );
      }
    }

    console.log('📄 Lendo conteúdo do arquivo:', filePath);

    // Ler o arquivo diretamente do bucket
    const bucket = admin.storage().bucket('integrador-xml-xmlfiles');
    const file = bucket.file(filePath);
    
    const [content] = await file.download();
    const jsonContent = content.toString('utf-8');

    console.log('✅ Arquivo lido com sucesso');

    // 📋 Registrar auditoria se for tenant-scoped
    if (tenantId) {
      await AuditLogger.logJSONExtracted(
        request.auth.uid,
        tenantId,
        filePath,
        request
      );
    }

    return {
      success: true,
      content: jsonContent
    };
  } catch (error) {
    console.error('❌ Erro ao ler arquivo:', error);
    
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    
    throw new functions.https.HttpsError(
      'internal',
      error instanceof Error ? error.message : 'Erro ao ler arquivo'
    );
  }
});
