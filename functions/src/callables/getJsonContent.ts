import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { requireTenantAccess } from '../services/tenantAccess';

/**
 * Retorna o conteúdo do arquivo JSON armazenado no Cloud Storage
 * Evita CORS fazendo a requisição pelo servidor
 * 
 * Parâmetros:
 * - jsonFileName: string (path completo do arquivo no Storage)
 */
export const getJsonContent = functions.https.onCall(async (request) => {
  console.log('✅ getJsonContent chamado');
  console.log('Auth UID:', request.auth?.uid);
  console.log('JSON File:', request.data?.jsonFileName);
  
  try {
    // 1. Verificar autenticação
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // 2. Extrair parâmetros
    const { jsonFileName } = request.data as { jsonFileName: string };

    if (!jsonFileName || typeof jsonFileName !== 'string') {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'jsonFileName é obrigatório e deve ser uma string'
      );
    }

    // 3. Extrair tenantId do jsonFileName (formato: tenantId/nfe-55/...)
    const parts = jsonFileName.split('/');
    const tenantId = parts[0];
    
    console.log('Tenant ID extraído:', tenantId);
    console.log('Full path:', jsonFileName);
    
    if (!tenantId) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Nome de arquivo inválido'
      );
    }

    // 4. Verificar acesso ao tenant
    await requireTenantAccess(tenantId, request.auth);

    // 5. Buscar arquivo do Cloud Storage
    const bucket = admin.storage().bucket();
    const file = bucket.file(jsonFileName);

    console.log('Verificando existência do arquivo...');
    
    // 6. Verificar se existe
    const [exists] = await file.exists();
    if (!exists) {
      console.error('Arquivo não encontrado:', jsonFileName);
      throw new functions.https.HttpsError(
        'not-found',
        `Arquivo JSON não encontrado: ${jsonFileName}`
      );
    }

    console.log('Arquivo encontrado, fazendo download...');
    
    // 7. Baixar conteúdo
    const [buffer] = await file.download();
    const jsonText = buffer.toString('utf-8');

    // 8. Parse e retornar
    const jsonData = JSON.parse(jsonText);

    console.log('✅ JSON carregado com sucesso, tamanho:', jsonText.length);
    
    return {
      success: true,
      data: jsonData,
      fileName: jsonFileName,
    };
  } catch (error: any) {
    console.error('❌ Erro em getJsonContent:', error);

    if (error.code === 'unauthenticated' || error.code === 'permission-denied') {
      throw error;
    }

    if (error.code === 'invalid-argument' || error.code === 'not-found') {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao carregar JSON: ${error.message}`
    );
  }
});
