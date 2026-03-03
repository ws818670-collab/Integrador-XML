/**
 * Helper para buscar credenciais completas (Firestore + Secret Manager)
 */

import * as admin from 'firebase-admin';
import { SecretManagerService } from './secretManager';
import { AvalaraCredentials } from '../types';

function getDb() {
  return admin.firestore();
}

const secretManager = new SecretManagerService();

export interface CredentialsMetadata {
  clientId: string;
  environment: 'sandbox' | 'production';
  hasSecret?: boolean;
  updatedAt?: admin.firestore.Timestamp;
  updatedBy?: string;
}

/**
 * Busca credenciais completas para um tenant
 * - clientId e environment do Firestore
 * - clientSecret do Secret Manager
 * 
 * @returns Credenciais completas ou null se não encontradas
 */
export async function getCompleteCredentials(
  tenantId: string,
  environment: 'sandbox' | 'production'
): Promise<AvalaraCredentials | null> {
  try {
    // 1. Buscar metadata no Firestore
    const credDoc = await getDb()
      .collection('tenants')
      .doc(tenantId)
      .collection('credentials')
      .doc(environment)
      .get();

    if (!credDoc.exists) {
      console.warn(`⚠️ Credenciais não encontradas no Firestore: ${tenantId}/${environment}`);
      return null;
    }

    const metadata = credDoc.data() as CredentialsMetadata;

    // 2. Buscar clientSecret no Secret Manager
    const clientSecret = await secretManager.getSecret(tenantId, environment);

    if (!clientSecret) {
      // Fallback: tentar buscar secret do Firestore (migração gradual)
      const legacyData = credDoc.data() as any;
      if (legacyData.clientSecret) {
        console.warn(`⚠️ Usando clientSecret legado do Firestore (migrar para Secret Manager)`);
        return {
          clientId: metadata.clientId,
          clientSecret: legacyData.clientSecret,
          environment: metadata.environment,
        };
      }

      console.error(`❌ clientSecret não encontrado no Secret Manager: ${tenantId}/${environment}`);
      return null;
    }

    // 3. Retornar credenciais completas
    return {
      clientId: metadata.clientId,
      clientSecret,
      environment: metadata.environment,
    };
  } catch (error) {
    console.error(`❌ Erro ao buscar credenciais completas:`, error);
    throw error;
  }
}

/**
 * Verifica se credenciais estão completas (têm secret)
 */
export async function hasValidCredentials(
  tenantId: string,
  environment: 'sandbox' | 'production'
): Promise<boolean> {
  const credentials = await getCompleteCredentials(tenantId, environment);
  return credentials !== null && !!credentials.clientId && !!credentials.clientSecret;
}
