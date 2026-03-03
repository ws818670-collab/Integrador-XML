/**
 * LogQueryService - Queries otimizadas para logs de integração
 * 
 * Responsabilidades:
 * - Queries pré-optimizadas com índices
 * - Filtros por status, período, modelo, tenant
 * - Paginação eficiente
 * - Cache de metadados
 */

import * as admin from 'firebase-admin';

export interface LogQueryOptions {
  tenantId: string;
  status?: 'pending' | 'processing' | 'completed' | 'failed' | 'abandoned';
  modelo?: '55' | '57';
  environment?: 'sandbox' | 'production';
  startDate?: Date;
  endDate?: Date;
  userId?: string;
  limit?: number;
  offset?: number;
  orderBy?: 'createdAt' | 'updatedAt' | 'status';
  orderDirection?: 'asc' | 'desc';
}

export interface LogQueryResult {
  docs: FirebaseFirestore.DocumentSnapshot[];
  total: number;
  hasMore: boolean;
  lastDoc?: FirebaseFirestore.DocumentSnapshot;
}

export class LogQueryService {
  private db = admin.firestore();
  private cache: Map<string, { data: any; timestamp: number }> = new Map();
  private cacheTTL = 5 * 60 * 1000; // 5 minutos

  /**
   * Query otimizada: Buscar logs por múltiplos critérios
   */
  async queryLogs(options: LogQueryOptions): Promise<LogQueryResult> {
    const cacheKey = this.getCacheKey(options);
    
    // Verificar cache
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
      return cached.data;
    }

    try {
      let query: FirebaseFirestore.Query = this.db
        .collection('tenants')
        .doc(options.tenantId)
        .collection('integration_logs');

      // Aplicar filtros (orderBy precisa ser o último)
      if (options.status) {
        query = query.where('status', '==', options.status);
      }

      if (options.modelo) {
        query = query.where('modelo', '==', options.modelo);
      }

      if (options.environment) {
        query = query.where('environment', '==', options.environment);
      }

      if (options.userId) {
        query = query.where('userId', '==', options.userId);
      }

      // Filtro de período (requer índice composto)
      if (options.startDate || options.endDate) {
        if (options.startDate) {
          query = query.where(
            'createdAt',
            '>=',
            admin.firestore.Timestamp.fromDate(options.startDate)
          );
        }
        if (options.endDate) {
          query = query.where(
            'createdAt',
            '<=',
            admin.firestore.Timestamp.fromDate(options.endDate)
          );
        }
      }

      // Order by (padrão: createdAt descendente)
      const orderBy = options.orderBy || 'createdAt';
      const orderDir = options.orderDirection || 'desc';
      query = query.orderBy(
        orderBy,
        orderDir as FirebaseFirestore.OrderByDirection
      );

      // Pagination
      const limit = Math.min(options.limit || 50, 500);
      query = query.limit(limit + 1); // +1 para detectar próxima página

      if (options.offset) {
        // TODO: Usar startAfter para offset > 0
        // Por enquanto, usar documento anterior como referência
      }

      const snapshot = await query.get();
      const docs = snapshot.docs.slice(0, limit);
      const hasMore = snapshot.docs.length > limit;

      const result: LogQueryResult = {
        docs,
        total: docs.length,
        hasMore,
        lastDoc: docs[docs.length - 1]
      };

      // Cache result
      this.cache.set(cacheKey, { data: result, timestamp: Date.now() });

      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Erro ao consultar logs: ${errorMsg}`);
    }
  }

  /**
   * Buscar logs por período (otimizado)
   */
  async getLogsByDateRange(
    tenantId: string,
    startDate: Date,
    endDate: Date,
    limit: number = 100
  ): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      startDate,
      endDate,
      limit,
      orderBy: 'createdAt',
      orderDirection: 'desc'
    });
  }

  /**
   * Buscar logs por modelo
   */
  async getLogsByModelo(
    tenantId: string,
    modelo: '55' | '57',
    limit: number = 100
  ): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      modelo,
      limit,
      orderBy: 'createdAt',
      orderDirection: 'desc'
    });
  }

  /**
   * Buscar logs por status
   */
  async getLogsByStatus(
    tenantId: string,
    status: string,
    limit: number = 100
  ): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      status: status as any,
      limit,
      orderBy: 'updatedAt',
      orderDirection: 'desc'
    });
  }

  /**
   * Buscar logs de um usuário
   */
  async getUserLogs(
    tenantId: string,
    userId: string,
    limit: number = 50
  ): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      userId,
      limit,
      orderBy: 'createdAt',
      orderDirection: 'desc'
    });
  }

  /**
   * Buscar logs com erro
   */
  async getFailedLogs(
    tenantId: string,
    limit: number = 100
  ): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      status: 'failed',
      limit,
      orderBy: 'updatedAt',
      orderDirection: 'desc'
    });
  }

  /**
   * Obter estatísticas de logs
   */
  async getLogStats(tenantId: string): Promise<{
    total: number;
    byStatus: Record<string, number>;
    byModelo: Record<string, number>;
    byEnvironment: Record<string, number>;
    lastProcessed?: Date;
  }> {
    try {
      // Total de docs
      const totalSnapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection('integration_logs')
        .limit(1)
        .get();

      // Contar por status (requer agregação nativa - futuro)
      // Por enquanto, fazer queries separadas
      const statusCounts: Record<string, number> = {};
      const modelCounts: Record<string, number> = {};
      const envCounts: Record<string, number> = {};

      const statuses = ['completed', 'failed', 'pending', 'processing', 'abandoned'];
      for (const status of statuses) {
        const count = await this.db
          .collection('tenants')
          .doc(tenantId)
          .collection('integration_logs')
          .where('status', '==', status)
          .count()
          .get();
        statusCounts[status] = count.data().count;
      }

      const modelos = ['55', '57'];
      for (const modelo of modelos) {
        const count = await this.db
          .collection('tenants')
          .doc(tenantId)
          .collection('integration_logs')
          .where('modelo', '==', modelo)
          .count()
          .get();
        modelCounts[modelo] = count.data().count;
      }

      const envs = ['sandbox', 'production'];
      for (const env of envs) {
        const count = await this.db
          .collection('tenants')
          .doc(tenantId)
          .collection('integration_logs')
          .where('environment', '==', env)
          .count()
          .get();
        envCounts[env] = count.data().count;
      }

      return {
        total: Object.values(statusCounts).reduce((a, b) => a + b, 0),
        byStatus: statusCounts,
        byModelo: modelCounts,
        byEnvironment: envCounts,
        lastProcessed: new Date()
      };
    } catch (error) {
      console.error('Erro ao obter stats:', error);
      throw error;
    }
  }

  /**
   * Buscar logs recentes (últimas N horas)
   */
  async getRecentLogs(
    tenantId: string,
    hours: number = 24,
    limit: number = 100
  ): Promise<LogQueryResult> {
    const startDate = new Date();
    startDate.setHours(startDate.getHours() - hours);

    return this.getLogsByDateRange(tenantId, startDate, new Date(), limit);
  }

  /**
   * Buscar logs pendentes
   */
  async getPendingLogs(tenantId: string): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      status: 'pending',
      limit: 500,
      orderBy: 'createdAt',
      orderDirection: 'asc' // Oldest first
    });
  }

  /**
   * Buscar logs em processamento
   */
  async getProcessingLogs(tenantId: string): Promise<LogQueryResult> {
    return this.queryLogs({
      tenantId,
      status: 'processing',
      limit: 500,
      orderBy: 'updatedAt',
      orderDirection: 'asc'
    });
  }

  /**
   * Validar índices necessários
   */
  async validateIndexes(): Promise<{
    required: Array<{ name: string; fields: string[] }>;
    status: string;
  }> {
    const requiredIndexes = [
      {
        name: 'integration_logs_status_createdAt',
        fields: ['status', 'createdAt']
      },
      {
        name: 'integration_logs_modelo_createdAt',
        fields: ['modelo', 'createdAt']
      },
      {
        name: 'integration_logs_environment_createdAt',
        fields: ['environment', 'createdAt']
      },
      {
        name: 'integration_logs_userId_createdAt',
        fields: ['userId', 'createdAt']
      },
      {
        name: 'integration_logs_status_updatedAt',
        fields: ['status', 'updatedAt']
      },
      {
        name: 'integration_logs_createdAt_desc',
        fields: ['createdAt'] // Single field index for ordering
      }
    ];

    return {
      required: requiredIndexes,
      status: 'Execute: firebase deploy --only firestore:indexes'
    };
  }

  /**
   * Limpar cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Gerar chave de cache
   */
  private getCacheKey(options: LogQueryOptions): string {
    return `logs:${options.tenantId}:${options.status || 'all'}:${options.modelo || 'all'}:${options.environment || 'all'}:${options.userId || 'all'}`;
  }
}

export default new LogQueryService();
