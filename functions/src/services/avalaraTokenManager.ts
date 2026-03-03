// Utilitário para gerenciar tokens de autenticação Avalara

import axios from 'axios';
import { AvalaraCredentials, TokenResponse } from '../types';

const SANDBOX_AUTH_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token';
const PROD_AUTH_URL = 'https://api-gateway.avalarabrasil.com.br/oauth/token';

export class AvalaraTokenManager {
  private credentials: AvalaraCredentials;
  private currentToken: TokenResponse | null = null;
  private tokenExpiry: number = 0;

  constructor(credentials: AvalaraCredentials) {
    this.credentials = credentials;
  }

  async getAccessToken(): Promise<string> {
    // Verificar se token ainda é válido (com 5 min de margem)
    if (this.currentToken && this.tokenExpiry > Date.now() + 5 * 60 * 1000) {
      return this.currentToken.access_token;
    }

    // Obter novo token
    const authUrl = this.credentials.environment === 'sandbox' ? SANDBOX_AUTH_URL : PROD_AUTH_URL;

    console.log('🔑 Tentando autenticar no Avalara:', {
      environment: this.credentials.environment,
      authUrl,
      clientId: this.credentials.clientId?.substring(0, 8) + '...',
      hasClientSecret: !!this.credentials.clientSecret
    });

    try {
      // Preparar dados em formato URL-encoded
      const params = new URLSearchParams();
      params.append('grant_type', 'client_credentials');
      params.append('client_id', this.credentials.clientId);
      params.append('client_secret', this.credentials.clientSecret);

      const response = await axios.post<TokenResponse>(
        authUrl,
        params.toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      );

      this.currentToken = response.data;
      this.tokenExpiry = Date.now() + response.data.expires_in * 1000;

      return this.currentToken.access_token;
    } catch (error: any) {
      console.error('❌ Erro ao autenticar no Avalara:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        statusText: error.response?.statusText,
        config: {
          url: error.config?.url,
          clientId: this.credentials.clientId?.substring(0, 8) + '...',
          environment: this.credentials.environment
        }
      });
      
      const errorDetails = error.response?.data 
        ? JSON.stringify(error.response.data)
        : error.message;
      
      throw new Error(`Falha ao autenticar no Avalara: ${errorDetails}`);
    }
  }

  setCredentials(credentials: AvalaraCredentials): void {
    this.credentials = credentials;
    this.currentToken = null;
    this.tokenExpiry = 0;
  }
}
