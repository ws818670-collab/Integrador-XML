import axios from 'axios';
import * as admin from 'firebase-admin';
import { AvalaraCredentials } from '../types';
import { getCompleteCredentials } from './credentialsHelper';

const SANDBOX_AUTH_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token';
const PROD_AUTH_URL    = 'https://api-gateway.avalarabrasil.com.br/oauth/token';
const BUFFER_MS        = 5 * 60 * 1000; // renovar 5 min antes de expirar

/**
 * Retorna um access token válido para o tenant/ambiente.
 * Usa Firestore como cache entre instâncias de Cloud Functions.
 * Autentica com a Avalara apenas quando o token expirar.
 */
export async function getAvalaraToken(
  tenantId: string,
  environment: 'sandbox' | 'production'
): Promise<string> {
  const db = admin.firestore();
  const cacheRef = db
    .collection('tenants').doc(tenantId)
    .collection('auth_cache').doc(environment);

  // Leitura rápida sem transação — caminho quente (token válido)
  const cached = await cacheRef.get();
  if (cached.exists) {
    const { accessToken, expiresAt } = cached.data() as {
      accessToken: string;
      expiresAt: admin.firestore.Timestamp;
    };
    if (expiresAt.toMillis() - Date.now() > BUFFER_MS) {
      return accessToken;
    }
  }

  // Cache miss ou expirado — usa transação para evitar race condition (thundering herd)
  // Somente uma invocação autentica; as demais leem o token recém-salvo.
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(cacheRef);
    if (snap.exists) {
      const { accessToken, expiresAt } = snap.data() as {
        accessToken: string;
        expiresAt: admin.firestore.Timestamp;
      };
      if (expiresAt.toMillis() - Date.now() > BUFFER_MS) {
        return accessToken; // outra invocação já renovou
      }
    }

    const credentials = await getCompleteCredentials(tenantId, environment);
    if (!credentials?.clientId || !credentials?.clientSecret) {
      throw new Error(`Credenciais não encontradas para ${tenantId}/${environment}`);
    }

    const authUrl = environment === 'sandbox' ? SANDBOX_AUTH_URL : PROD_AUTH_URL;
    const response = await axios.post(
      authUrl,
      new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    const accessToken: string = response.data.access_token;
    if (!accessToken) {
      throw new Error(`Avalara retornou access_token inválido para ${tenantId}/${environment}`);
    }
    const expiresIn: number = response.data.expires_in || 86400;

    tx.set(cacheRef, {
      accessToken,
      expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + expiresIn * 1000),
      refreshedAt: admin.firestore.Timestamp.now(),
    });

    console.log(`🔑 Token Avalara renovado para ${tenantId}/${environment} (válido por ${expiresIn}s)`);
    return accessToken;
  });
}

/**
 * @deprecated Use getAvalaraToken(tenantId, environment) — cache em Firestore.
 * Mantida para compatibilidade com AvalaraFiscalService.
 */
export class AvalaraTokenManager {
  private credentials: AvalaraCredentials;
  private currentToken: string | null = null;
  private tokenExpiry: number = 0;

  constructor(credentials: AvalaraCredentials) {
    this.credentials = credentials;
  }

  async getAccessToken(): Promise<string> {
    if (this.currentToken && this.tokenExpiry > Date.now() + 5 * 60 * 1000) {
      return this.currentToken;
    }
    const authUrl = this.credentials.environment === 'sandbox' ? SANDBOX_AUTH_URL : PROD_AUTH_URL;
    const response = await axios.post(
      authUrl,
      new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.credentials.clientId,
        client_secret: this.credentials.clientSecret,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    this.currentToken = response.data.access_token;
    this.tokenExpiry = Date.now() + response.data.expires_in * 1000;
    return this.currentToken!;
  }

  setCredentials(credentials: AvalaraCredentials): void {
    this.credentials = credentials;
    this.currentToken = null;
    this.tokenExpiry = 0;
  }
}
