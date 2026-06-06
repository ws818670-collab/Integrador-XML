// Types locais para evitar include do shared (será sincronizado)

export interface AvalaraCredentials {
  clientId: string;
  clientSecret: string;
  environment: 'sandbox' | 'production';
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

export interface NFeData {
  modelo: '55' | '57';
  xml: string;
  fileName: string;
  uploadedAt: Date;
}

export interface IntegrationLog {
  id: string;
  fileName: string;
  modelo: string;
  status: 'pending' | 'processing' | 'success' | 'failed';
  environment?: 'sandbox' | 'production';
  userId: string;
  integrationId?: string;
  correlationId?: string;
  numero?: string;
  serie?: string;
  chaveAcesso?: string;
  error?: string;
  processLogs?: string[];
  jsonFileName?: string;
  jsonData?: Record<string, any>;  // JSON processado armazenado no Firestore
  responseFileName?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MappingVersion {
  version: string;
  modelo: '55' | '57';
  schema: Record<string, unknown>;
  createdAt: Date;
  active: boolean;
}
