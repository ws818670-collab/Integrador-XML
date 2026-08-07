// Serviço para integração com API Tax Compliance do Avalara

import axios, { AxiosInstance } from 'axios';
import { getAvalaraToken } from './avalaraTokenManager';
import { AvalaraCredentials } from '../types';

interface FiscalDocumentPayload {
  [key: string]: unknown; // Estrutura livre conforme Avalara Tax Compliance
}

interface IntegrationResponse {
  id: string;
  status: string;
  message?: string;
  httpStatus?: number;
}

const SANDBOX_API_URL = 'https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';
const PROD_API_URL = 'https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe';

const SANDBOX_INTEGRATION_URL = 'https://api-taxcompliance.sandbox.avalarabrasil.com.br/v2/integration';
const PROD_INTEGRATION_URL = 'https://api-taxcompliance.avalarabrasil.com.br/v2/integration';

export class AvalaraFiscalService {
  private axiosInstance: AxiosInstance;
  private credentials: AvalaraCredentials;
  private tenantId: string;

  constructor(credentials: AvalaraCredentials, tenantId: string) {
    this.credentials = credentials;
    this.tenantId = tenantId;
    this.axiosInstance = axios.create();
  }

  async sendFiscalDocument(document: FiscalDocumentPayload): Promise<IntegrationResponse> {
    try {
      const accessToken = await getAvalaraToken(this.tenantId, this.credentials.environment);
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
      const accessToken = await getAvalaraToken(this.tenantId, this.credentials.environment);
      const baseUrl = this.credentials.environment === 'sandbox' ? SANDBOX_INTEGRATION_URL : PROD_INTEGRATION_URL;
      const url = `${baseUrl}/${integrationId}`;

      const response = await this.axiosInstance.get<IntegrationResponse>(
        url,
        {
          validateStatus: (status) => (status >= 200 && status < 300) || status === 204,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (response.status === 204 || !response.data) {
        return {
          id: integrationId,
          status: 'pending',
          httpStatus: 204
        };
      }

      const data = (response.data || {}) as any;
      const effectiveHttpStatus = Number(data?.httpStatusCode || response.status || 200);
      const normalizedStatus = data?.status
        || data?.integrationStatus
        || (effectiveHttpStatus >= 400 ? 'REJECTED' : 'CONFIRMED');

      // Extrair mensagem de erro de result.errors (campo específico) ou title como fallback
      let message: string | undefined;
      const errors = data?.result?.errors;
      if (errors && typeof errors === 'object' && Object.keys(errors).length > 0) {
        message = Object.entries(errors)
          .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join('; ') : String(msgs)}`)
          .join(' | ');
      } else {
        message = data?.result?.title || data?.message;
      }

      return {
        ...data,
        id: data?.id || data?.ticket || integrationId,
        status: String(normalizedStatus),
        message,
        httpStatus: effectiveHttpStatus
      };
    } catch (error) {
      const errorMsg = axios.isAxiosError(error)
        ? `Erro ao consultar status: ${error.response?.status || 'sem-status'} - ${typeof error.response?.data === 'string' ? error.response?.data : JSON.stringify(error.response?.data || error.message)}`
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
        const normalizedStatus = (lastResponse.status || '').toLowerCase();

        // Se status está pronto ou final, retorna
        if (normalizedStatus && !['pending', 'processing'].includes(normalizedStatus)) {
          return lastResponse;
        }

        if (attempt < maxAttempts) {
          console.log(
            `Polling integração ${integrationId}: tentativa ${attempt}/${maxAttempts}, status=${lastResponse.status}`
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      } catch (error) {
        const axiosError = error as any;
        const statusCode = axiosError?.response?.status as number | undefined;
        const transient = !statusCode || statusCode === 408 || statusCode === 429 || statusCode >= 500;

        console.error(`Erro no polling (tentativa ${attempt}): ${error}`);
        if (!transient || attempt === maxAttempts) {
          throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    return lastResponse || { id: integrationId, status: 'unknown', message: 'Timeout no polling' };
  }

  setCredentials(credentials: AvalaraCredentials): void {
    this.credentials = credentials;
  }

  /**
   * Consulta status de documento enviado ao Avalara.
   * Obtém token via AvalaraTokenManager — nunca autentica diretamente.
   */
  static async checkStatus(
    tenantId: string,
    environment: 'sandbox' | 'production',
    avalaraDocumentId: string
  ): Promise<{ status: string; errorMessage?: string; rawResponse: unknown }> {
    const accessToken = await getAvalaraToken(tenantId, environment);
    const baseUrl = environment === 'sandbox' ? SANDBOX_INTEGRATION_URL : PROD_INTEGRATION_URL;
    const url = `${baseUrl}/${avalaraDocumentId}`;

    try {
      const response = await axios.get(url, {
        validateStatus: (s) => (s >= 200 && s < 300) || s === 204,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 204 || !response.data) {
        return { status: 'pending', rawResponse: null };
      }

      const data = response.data as any;
      const httpStatusCode = Number(data?.httpStatusCode || response.status || 200);
      // 204 = ainda processando; 200 com body = confirmado; 4xx = rejeitado
      const rawStatus: string = data?.status || data?.integrationStatus
        || (httpStatusCode >= 400 ? 'rejected' : httpStatusCode === 204 ? 'pending' : 'confirmed');
      const normalizedStatus = rawStatus.toLowerCase();

      let errorMessage: string | undefined;
      const errors = data?.result?.errors;
      if (errors && typeof errors === 'object' && Object.keys(errors).length > 0) {
        errorMessage = Object.entries(errors)
          .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join('; ') : String(msgs)}`)
          .join(' | ');
      } else if (httpStatusCode >= 400) {
        errorMessage = data?.result?.title || data?.message || `HTTP ${httpStatusCode}`;
      }

      return { status: normalizedStatus, errorMessage, rawResponse: data };
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        const status = error.response.status;
        const detail = typeof error.response.data === 'string'
          ? error.response.data
          : JSON.stringify(error.response.data);
        throw new Error(`Avalara checkStatus HTTP ${status}: ${detail}`);
      }
      throw new Error(`Erro de conexão ao consultar status: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Envia documento fiscal ao Avalara usando credenciais do tenant.
   * Obtém token via AvalaraTokenManager — nunca autentica diretamente.
   */
  static async send(
    tenantId: string,
    environment: 'sandbox' | 'production',
    jsonPayload: Record<string, unknown>
  ): Promise<{ avalaraDocumentId: string; rawResponse: unknown }> {
    const accessToken = await getAvalaraToken(tenantId, environment);
    const apiUrl = environment === 'sandbox' ? SANDBOX_API_URL : PROD_API_URL;

    try {
      const response = await axios.post(apiUrl, jsonPayload, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      const rawId = typeof response.data === 'string'
        ? response.data
        : (response.data as any)?.id;
      if (!rawId || typeof rawId !== 'string') {
        throw new Error(`Avalara retornou resposta sem ID de documento válido: ${JSON.stringify(response.data)}`);
      }
      return { avalaraDocumentId: rawId, rawResponse: response.data };
    } catch (error) {
      if (axios.isAxiosError(error) && error.response) {
        const status = error.response.status;
        const detail = typeof error.response.data === 'string'
          ? error.response.data
          : JSON.stringify(error.response.data);
        throw new Error(`Avalara HTTP ${status}: ${detail}`);
      }
      throw new Error(`Erro de conexão com Avalara: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
