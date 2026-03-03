// Serviço para integração com API Tax Compliance do Avalara

import axios, { AxiosInstance } from 'axios';
import { AvalaraTokenManager } from './avalaraTokenManager';
import { AvalaraCredentials } from '../types';

interface FiscalDocumentPayload {
  [key: string]: unknown; // Estrutura livre conforme Avalara Tax Compliance
}

interface IntegrationResponse {
  id: string;
  status: string;
  message?: string;
}

const SANDBOX_API_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const PROD_API_URL = 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';

const SANDBOX_INTEGRATION_URL = 'https://api-taxcompliance.avalarabrasil.com.br/v2/integration';
const PROD_INTEGRATION_URL = 'https://api-taxcompliance.avalarabrasil.com.br/v2/integration';

export class AvalaraFiscalService {
  private tokenManager: AvalaraTokenManager;
  private axiosInstance: AxiosInstance;
  private credentials: AvalaraCredentials;

  constructor(credentials: AvalaraCredentials) {
    this.credentials = credentials;
    this.tokenManager = new AvalaraTokenManager(credentials);
    this.axiosInstance = axios.create();
  }

  async sendFiscalDocument(document: FiscalDocumentPayload): Promise<IntegrationResponse> {
    try {
      const accessToken = await this.tokenManager.getAccessToken();
      const apiUrl = this.credentials.environment === 'sandbox' ? SANDBOX_API_URL : PROD_API_URL;

      const response = await this.axiosInstance.post<IntegrationResponse>(
        apiUrl,
        document,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        // Se há resposta de erro da API
        if (error.response) {
          const status = error.response.status;
          const errorData = JSON.stringify(error.response.data, null, 2);
          const errorMsg = `HTTP ${status} - Avalara API Error:\n${errorData}`;
          throw new Error(errorMsg);
        }
        // Se não conseguiu conectar
        const msg = error.message || 'Erro desconhecido';
        throw new Error(`Erro de conexão com Avalara: ${msg}`);
      }
      // Erro genérico
      throw new Error(`Erro ao enviar documento: ${error}`);
    }
  }

  async getIntegrationStatus(integrationId: string): Promise<IntegrationResponse> {
    try {
      const accessToken = await this.tokenManager.getAccessToken();
      const baseUrl = this.credentials.environment === 'sandbox' ? SANDBOX_INTEGRATION_URL : PROD_INTEGRATION_URL;
      const url = `${baseUrl}/${integrationId}`;

      const response = await this.axiosInstance.get<IntegrationResponse>(
        url,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      const errorMsg = axios.isAxiosError(error)
        ? `Erro ao consultar status: ${error.response?.status} - ${error.response?.data}`
        : `Erro ao consultar status: ${error}`;
      throw new Error(errorMsg);
    }
  }

  async pollIntegrationStatus(
    integrationId: string,
    maxAttempts: number = 30,
    delayMs: number = 2000
  ): Promise<IntegrationResponse> {
    let lastResponse: IntegrationResponse | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        lastResponse = await this.getIntegrationStatus(integrationId);

        // Se status está pronto ou final, retorna
        if (lastResponse.status && !['pending', 'processing'].includes(lastResponse.status)) {
          return lastResponse;
        }

        if (attempt < maxAttempts) {
          console.log(
            `Polling integração ${integrationId}: tentativa ${attempt}/${maxAttempts}, status=${lastResponse.status}`
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      } catch (error) {
        console.error(`Erro no polling (tentativa ${attempt}): ${error}`);
        if (attempt === maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    return lastResponse || { id: integrationId, status: 'unknown', message: 'Timeout no polling' };
  }

  setCredentials(credentials: AvalaraCredentials): void {
    this.credentials = credentials;
    this.tokenManager.setCredentials(credentials);
  }
}
