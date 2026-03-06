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
    let clientSecret = await secretManager.getSecret(tenantId, environment);

    // Fallback: segredo legado salvo com naming incorreto
    if (!clientSecret) {
      const legacyTenantId = `tenant-${tenantId}-avalara-${environment}`;
      const legacySecret = await secretManager.getSecret(legacyTenantId, environment);

      if (legacySecret) {
        console.warn(`⚠️ Secret legado detectado para ${tenantId}/${environment}. Migrando para naming correto...`);
        await secretManager.saveSecret(tenantId, environment, legacySecret);
        clientSecret = legacySecret;

        await getDb()
          .collection('tenants')
          .doc(tenantId)
          .collection('credentials')
          .doc(environment)
          .set(
            {
              hasSecret: true,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
      }
    }

    if (!clientSecret) {
      // Se metadata indica secret, mas não existe no Secret Manager,
      // sincronizar estado para evitar falso positivo no frontend.
      if (metadata.hasSecret) {
        try {
          await getDb()
            .collection('tenants')
            .doc(tenantId)
            .collection('credentials')
            .doc(environment)
            .set(
              {
                hasSecret: false,
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              },
              { merge: true }
            );
          console.warn(`⚠️ Metadata corrigida: hasSecret=false para ${tenantId}/${environment}`);
        } catch (syncError) {
          console.error(`❌ Erro ao sincronizar metadata de credenciais:`, syncError);
        }
      }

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
