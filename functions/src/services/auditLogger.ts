/**
 * Serviço de Auditoria - Registra alterações sensíveis
 * - Mudanças de credenciais
 * - Criação de usuários
 * - Execução em produção
 * - Trocas de ambiente
 */

import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';
import { removeUndefinedRecursive } from '../utils/firestoreUtils';
import { tenantCollection } from './tenantAccess';
import { RetentionService } from './retentionService';

export interface AdminActionLog {
  action: string;
  tenantId: string;
  performedBy: string;
  timestamp: admin.firestore.Timestamp;
  expiresAt?: admin.firestore.Timestamp;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface AuditLog {
  action: string; // 'CREDENTIALS_SAVED', 'CREDENTIALS_UPDATED', 'USER_CREATED', 'PRODUCTION_EXECUTED', etc
  timestamp: admin.firestore.Timestamp;
  expiresAt?: admin.firestore.Timestamp;
  userId: string;
  tenantId?: string;
  environment?: 'sandbox' | 'production';
  details: {
    clientId?: string;
    email?: string;
    role?: string;
    oldEnvironment?: string;
    newEnvironment?: string;
    modelo?: '55' | '57';
    reason?: string;
    [key: string]: any;
  };
  ipAddress?: string;
  userAgent?: string;
}

function getDb() {
  return admin.firestore();
}

export class AuditLogger {
  /**
   * Registra um evento de auditoria
   */
  static async log(
    action: string,
    userId: string,
    details: AuditLog['details'],
    request?: any,
    tenantId?: string,
    environment?: 'sandbox' | 'production'
  ): Promise<void> {
    try {
      const cleanDetails = removeUndefinedRecursive(details);
      const ipAddress = request?.rawRequest?.headers?.['x-forwarded-for'] ||
        request?.rawRequest?.connection?.remoteAddress ||
        (request?.headers?.['x-forwarded-for'] as string) ||
        'unknown';
      const userAgent = request?.rawRequest?.headers?.['user-agent'] ||
        (request?.headers?.['user-agent'] as string) ||
        'unknown';
      const expiresAt = await RetentionService.calculateExpiresAt(tenantId);

      const auditEntry: AuditLog = {
        action,
        timestamp: admin.firestore.Timestamp.now(),
        expiresAt,
        userId,
        details: cleanDetails,
        ...(tenantId ? { tenantId } : {}),
        ...(environment ? { environment } : {}),
        ...(ipAddress ? { ipAddress } : {}),
        ...(userAgent ? { userAgent } : {})
      };

      const db = getDb();
      const batch = db.batch();
      batch.set(db.collection('audit_logs').doc(), auditEntry);
      if (tenantId) {
        batch.set(tenantCollection(tenantId, 'auditLogs').doc(), auditEntry);
      }
      await batch.commit();

      console.log(`📋 AUDITORIA: ${action} por ${userId}`, details);
    } catch (error) {
      // Não falhar a operação se auditoria falhar, apenas logar erro
      console.error('❌ Erro ao registrar auditoria:', error);
    }
  }

  /**
   * Auditoria: Credenciais salvas/alteradas
   */
  static async logCredentialsSaved(
    userId: string,
    tenantId: string,
    environment: 'sandbox' | 'production',
    clientId: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'CREDENTIALS_SAVED',
      userId,
      {
        clientId,
        message: `Credenciais salvas para ${environment}`
      },
      request,
      tenantId,
      environment
    );
  }

  /**
   * Auditoria: Autenticação validada
   */
  static async logAuthValidated(
    userId: string,
    tenantId: string,
    environment: 'sandbox' | 'production',
    clientId: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'AUTH_VALIDATED',
      userId,
      {
        clientId,
        message: `Autenticação validada com sucesso em ${environment}`
      },
      request,
      tenantId,
      environment
    );
  }

  /**
   * Auditoria: Usuário criado
   */
  static async logUserCreated(
    adminUserId: string,
    newUserEmail: string,
    newUserRole: 'admin' | 'user',
    clientIds: string[],
    request?: any
  ): Promise<void> {
    await this.log(
      'USER_CREATED',
      adminUserId,
      {
        email: newUserEmail,
        role: newUserRole,
        assignedClients: clientIds,
        message: `Novo usuário criado: ${newUserEmail}`
      },
      request
    );
  }

  /**
   * Auditoria: XML processado em produção
   */
  static async logProductionExecution(
    userId: string,
    tenantId: string,
    modelo: '55' | '57',
    filePath: string,
    integrationId?: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'PRODUCTION_EXECUTION',
      userId,
      {
        modelo,
        filePath,
        integrationId,
        message: `XML (Modelo ${modelo}) enviado para PRODUÇÃO`
      },
      request,
      tenantId,
      'production'
    );
  }

  /**
   * Auditoria: Ambiente trocado
   */
  static async logEnvironmentSwitch(
    userId: string,
    tenantId: string,
    oldEnv: 'sandbox' | 'production',
    newEnv: 'sandbox' | 'production',
    request?: any
  ): Promise<void> {
    await this.log(
      'ENVIRONMENT_SWITCHED',
      userId,
      {
        oldEnvironment: oldEnv,
        newEnvironment: newEnv,
        message: `Ambiente trocado de ${oldEnv} para ${newEnv}`
      },
      request,
      tenantId,
      newEnv
    );
  }

  /**
   * Auditoria: Logs deletados
   */
  static async logLogsDeleted(
    userId: string,
    tenantId: string,
    count: number,
    request?: any
  ): Promise<void> {
    await this.log(
      'LOGS_DELETED',
      userId,
      {
        deletedCount: count,
        message: `${count} logs deletados`
      },
      request,
      tenantId
    );
  }

  /**
   * Auditoria: Integração reprocessada
   */
  static async logReprocessing(
    userId: string,
    tenantId: string,
    logId: string,
    environment: 'sandbox' | 'production',
    reason?: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'INTEGRATION_REPROCESSED',
      userId,
      {
        logId,
        reason: reason || 'Sem razão informada',
        message: `Integração reprocessada (${environment})`
      },
      request,
      tenantId,
      environment
    );
  }

  /**
   * Auditoria: Falha de autenticação
   */
  static async logAuthFailure(
    userId: string,
    tenantId: string,
    environment: 'sandbox' | 'production',
    error: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'AUTH_FAILURE',
      userId,
      {
        error,
        message: `Falha na autenticação em ${environment}`
      },
      request,
      tenantId,
      environment
    );
  }

  /**
   * Auditoria: Arquivo JSON extraído
   */
  static async logJSONExtracted(
    userId: string,
    tenantId: string,
    filePath: string,
    request?: any
  ): Promise<void> {
    await this.log(
      'JSON_EXTRACTED',
      userId,
      {
        filePath,
        message: `Arquivo JSON extraído do Storage`
      },
      request,
      tenantId
    );
  }

  /**
   * Auditoria: Ação administrativa padronizada (RF-09.3)
   * Registra em /tenants/{tenantId}/auditLogs/{logId} via tenantCollection()
   */
  static async logAdminAction(params: {
    action: string;
    tenantId: string;
    performedBy: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    timestamp?: admin.firestore.Timestamp;
  }): Promise<void> {
    try {
      const expiresAt = await RetentionService.calculateExpiresAt(params.tenantId);
      const entry: AdminActionLog = {
        action: params.action,
        tenantId: params.tenantId,
        performedBy: params.performedBy,
        timestamp: params.timestamp ?? admin.firestore.Timestamp.now(),
        expiresAt,
        ...(params.before ? { before: removeUndefinedRecursive(params.before as Record<string, unknown>) } : {}),
        ...(params.after  ? { after:  removeUndefinedRecursive(params.after  as Record<string, unknown>) } : {}),
      };
      const db = getDb();
      const adminBatch = db.batch();
      const entryWithUserId = { ...entry, userId: params.performedBy };
      if (params.tenantId) {
        adminBatch.set(tenantCollection(params.tenantId, 'auditLogs').doc(), entryWithUserId);
      }
      adminBatch.set(db.collection('audit_logs').doc(), entryWithUserId);
      await adminBatch.commit();
      console.log(`📋 AUDIT ADMIN: ${params.action} por ${params.performedBy}`);
    } catch (error) {
      console.error('❌ Erro ao registrar auditoria admin:', error);
    }
  }

  /**
   * Auditoria: Tentativa idempotente de reprocessamento
   */
  static async logIdempotentRetry(
    tenantId: string,
    userId: string,
    modelo: string,
    hash: string,
    previousStatus: 'success' | 'error',
    request?: any
  ): Promise<void> {
    await this.log(
      'IDEMPOTENT_RETRY',
      userId,
      {
        modelo: modelo as '55' | '57',
        hash: hash.substring(0, 16) + '...',
        previousStatus,
        message: `Tentativa de reprocessamento de XML já ${previousStatus === 'success' ? 'processado com sucesso' : 'que falhou'}`
      },
      request,
      tenantId
    );
  }

  /**
   * Auditoria: Transição de estado de integração
   */
  static async logStateTransition(
    tenantId: string,
    userId: string,
    integrationId: string,
    fromState: string,
    toState: string,
    message?: string,
    request?: any,
    environment?: 'sandbox' | 'production'
  ): Promise<void> {
    await this.log(
      'STATE_TRANSITION',
      userId,
      {
        integrationId,
        fromState,
        toState,
        message,
        stateFlow: `${fromState} → ${toState}`
      },
      request,
      tenantId,
      environment
    );
  }
}
