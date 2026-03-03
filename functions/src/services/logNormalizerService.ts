/**
 * LogNormalizerService - Normaliza e valida estrutura de logs
 * 
 * Garante que todos os logs têm:
 * - status: pending | processing | completed | failed | abandoned
 * - modelo: '55' | '57'
 * - environment: sandbox | production
 * - createdAt e updatedAt (timestamps)
 * - userId (auditoria)
 * - tenantId (multi-tenant)
 */

import * as admin from 'firebase-admin';

export interface NormalizedLog {
  // Identificadores
  id: string;
  tenantId: string;
  userId: string;

  // Status
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'abandoned';
  statusHistory?: Array<{
    status: string;
    timestamp: admin.firestore.Timestamp;
    reason?: string;
  }>;

  // Configuração
  modelo: '55' | '57';
  environment: 'sandbox' | 'production';

  // Dados do documento
  fileName?: string;
  fileHash?: string;
  fileSize?: number;

  // Auditoria
  createdAt: admin.firestore.Timestamp;
  updatedAt: admin.firestore.Timestamp;
  createdBy?: string;
  updatedBy?: string;

  // Resultado da integração
  integrationId?: string;
  statusCode?: number;
  errorMessage?: string;
  errorDetails?: Record<string, any>;

  // Métricas
  durationMs?: number;
  retryCount?: number;
  lastRetryAt?: admin.firestore.Timestamp;

  // Dados processados
  xmlData?: Record<string, any>;
  jsonData?: Record<string, any>;
  avalaraResponse?: Record<string, any>;

  // Índices para query
  year?: number; // Para particionamento
  month?: number;
  day?: number;
  hour?: number;

  // Tags para filtragem
  tags?: string[];
  customFields?: Record<string, any>;
}

export class LogNormalizerService {
  private db = admin.firestore();

  /**
   * Normalizar log antes de salvar
   */
  normalizeLog(data: any): Partial<NormalizedLog> {
    const now = admin.firestore.Timestamp.now();

    // Extrair e validar status
    let status: NormalizedLog['status'] = 'pending';
    if (data.status && ['pending', 'processing', 'completed', 'failed', 'abandoned'].includes(data.status)) {
      status = data.status;
    }

    // Extrair e validar modelo
    let modelo: NormalizedLog['modelo'] = '55';
    if (data.modelo === '57') {
      modelo = '57';
    }

    // Extrair e validar environment
    let environment: NormalizedLog['environment'] = 'sandbox';
    if (data.environment === 'production') {
      environment = 'production';
    }

    // Timestamps
    const createdAt = data.createdAt || now;
    const updatedAt = data.updatedAt || now;

    // Extrair data para particionamento
    const createdDate = createdAt instanceof admin.firestore.Timestamp 
      ? createdAt.toDate() 
      : new Date(createdAt);

    return {
      status,
      modelo,
      environment,
      createdAt,
      updatedAt,
      userId: data.userId || data.createdBy || 'unknown',
      fileName: data.fileName?.toString().slice(0, 255), // Limitar tamanho
      fileHash: data.fileHash,
      fileSize: Number(data.fileSize) || 0,
      integrationId: data.integrationId,
      statusCode: Number(data.statusCode),
      errorMessage: data.errorMessage?.toString().slice(0, 1000),
      errorDetails: this.sanitizeObject(data.errorDetails),
      durationMs: Number(data.durationMs),
      retryCount: Number(data.retryCount) || 0,
      statusHistory: Array.isArray(data.statusHistory) ? data.statusHistory : undefined,
      tags: Array.isArray(data.tags) ? data.tags : undefined,
      // Campos de índice para queries
      year: createdDate.getFullYear(),
      month: createdDate.getMonth() + 1,
      day: createdDate.getDate(),
      hour: createdDate.getHours()
    };
  }

  /**
   * Validar se log está normalizado
   */
  validateNormalizedLog(log: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Status
    if (!log.status || !['pending', 'processing', 'completed', 'failed', 'abandoned'].includes(log.status)) {
      errors.push('Status inválido ou ausente');
    }

    // Modelo
    if (!log.modelo || !['55', '57'].includes(log.modelo)) {
      errors.push('Modelo inválido ou ausente');
    }

    // Environment
    if (!log.environment || !['sandbox', 'production'].includes(log.environment)) {
      errors.push('Environment inválido ou ausente');
    }

    // Timestamps
    if (!log.createdAt) {
      errors.push('createdAt ausente');
    }
    if (!log.updatedAt) {
      errors.push('updatedAt ausente');
    }

    // UserId
    if (!log.userId) {
      errors.push('userId ausente');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Migrar logs antigos para novo formato
   */
  async migrateOldLogs(tenantId: string): Promise<{
    migrated: number;
    failed: number;
    errors: Array<{ docId: string; error: string }>;
  }> {
    const errors: Array<{ docId: string; error: string }> = [];
    let migrated = 0;
    let failed = 0;

    try {
      const snapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .get();

      for (const doc of snapshot.docs) {
        try {
          const data = doc.data();
          const normalized = this.normalizeLog(data);
          const validation = this.validateNormalizedLog({ ...data, ...normalized });

          if (!validation.valid) {
            errors.push({
              docId: doc.id,
              error: validation.errors.join('; ')
            });
            failed++;
            continue;
          }

          // Atualizar documento
          await doc.ref.update(normalized);
          migrated++;
        } catch (error) {
          failed++;
          errors.push({
            docId: doc.id,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      }

      return { migrated, failed, errors };
    } catch (error) {
      throw new Error(`Erro ao migrar logs: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Verificar integridade dos dados
   */
  async checkLogsIntegrity(tenantId: string): Promise<{
    total: number;
    normalized: number;
    denormalized: number;
    issues: Array<{ docId: string; issues: string[] }>;
  }> {
    const issues: Array<{ docId: string; issues: string[] }> = [];

    try {
      const snapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .get();

      let normalized = 0;
      let denormalized = 0;

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const validation = this.validateNormalizedLog(data);

        if (validation.valid) {
          normalized++;
        } else {
          denormalized++;
          issues.push({
            docId: doc.id,
            issues: validation.errors
          });
        }
      }

      return {
        total: snapshot.size,
        normalized,
        denormalized,
        issues
      };
    } catch (error) {
      throw new Error(`Erro ao verificar integridade: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Sanitizar objeto antes de salvar (remover valores muito grandes)
   */
  private sanitizeObject(obj: any, maxDepth: number = 10, currentDepth: number = 0): any {
    if (currentDepth > maxDepth) {
      return '[MAX_DEPTH_EXCEEDED]';
    }

    if (obj === null || obj === undefined) {
      return obj;
    }

    if (typeof obj !== 'object') {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.slice(0, 100).map(item => this.sanitizeObject(item, maxDepth, currentDepth + 1));
    }

    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      // Limitar tamanho de strings
      if (typeof value === 'string') {
        sanitized[key] = value.slice(0, 10000);
      } else {
        sanitized[key] = this.sanitizeObject(value, maxDepth, currentDepth + 1);
      }
    }

    return sanitized;
  }
}

export default new LogNormalizerService();
