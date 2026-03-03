/**
 * LifecycleManager - Gerencia políticas de retenção e cleanup de dados
 * 
 * Compliance Fiscal Brasileira:
 * - NFe/CTe: 10 anos (Lei 8.949/94 + RFB)
 * - Logs de integração: 2 anos (auditoria + compliance)
 * - Credenciais expiradas: 30 dias (segurança)
 * - Backups: 1 ano (RFB)
 */

import * as admin from 'firebase-admin';

export interface RetentionPolicy {
  collection: string;
  subcollection?: string;
  ttlDays: number;
  criteria?: (doc: FirebaseFirestore.DocumentSnapshot) => boolean;
  description: string;
}

export class LifecycleManager {
  private db = admin.firestore();
  private storage = admin.storage();

  // Políticas de retenção configuradas
  private retentionPolicies: RetentionPolicy[] = [
    {
      collection: 'tenants',
      subcollection: 'integration_logs',
      ttlDays: 730, // 2 anos
      criteria: (doc) => {
        const data = doc.data();
        return data?.status === 'completed' || data?.status === 'failed';
      },
      description: 'Logs de integração completados (2 anos)'
    },
    {
      collection: 'tenants',
      subcollection: 'audit_logs',
      ttlDays: 730, // 2 anos
      description: 'Logs de auditoria (2 anos)'
    },
    {
      collection: 'tenants',
      subcollection: 'integration_states',
      ttlDays: 90, // 90 dias (dados transitórios)
      criteria: (doc) => {
        const data = doc.data();
        return ['completed', 'failed', 'abandoned'].includes(data?.state);
      },
      description: 'Estados de integração finalizados (90 dias)'
    },
    {
      collection: 'tenants',
      subcollection: 'queued_tasks',
      ttlDays: 30, // 30 dias (dados de fila)
      criteria: (doc) => {
        const data = doc.data();
        return data?.status === 'completed' || data?.status === 'failed';
      },
      description: 'Tarefas em fila processadas (30 dias)'
    },
    {
      collection: 'tenants',
      subcollection: 'credentials',
      ttlDays: 30, // 30 dias após expiração
      criteria: (doc) => {
        const data = doc.data();
        return data?.expiresAt && new Date(data.expiresAt.toDate()) < new Date();
      },
      description: 'Credenciais expiradas (30 dias após vencimento)'
    }
  ];

  /**
   * Executar limpeza de dados baseada em políticas de retenção
   */
  async executeRetentionCleanup(): Promise<{
    success: boolean;
    docsDeleted: number;
    errors: Array<{ path: string; error: string }>;
    timestamp: Date;
  }> {
    const errors: Array<{ path: string; error: string }> = [];
    let docsDeleted = 0;

    console.log('🧹 Iniciando cleanup de retenção de dados...');

    try {
      // Processar cada política
      for (const policy of this.retentionPolicies) {
        try {
          const result = await this.cleanupByPolicy(policy);
          docsDeleted += result.deleted;
          if (result.errors.length > 0) {
            errors.push(...result.errors);
          }
          console.log(`✅ ${policy.description}: ${result.deleted} docs deletados`);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          errors.push({
            path: `${policy.collection}/${policy.subcollection}`,
            error: errorMsg
          });
          console.error(`❌ Erro em ${policy.description}:`, errorMsg);
        }
      }

      // Cleanup de Storage (XMLs antigos sem referência)
      const storageResult = await this.cleanupStorage();
      docsDeleted += storageResult.deleted;
      if (storageResult.errors.length > 0) {
        errors.push(...storageResult.errors);
      }

      console.log(`\n📊 Cleanup concluído: ${docsDeleted} documentos/arquivos deletados`);

      return {
        success: errors.length === 0,
        docsDeleted,
        errors,
        timestamp: new Date()
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('❌ Erro geral no cleanup:', errorMsg);
      throw error;
    }
  }

  /**
   * Cleanup para uma política específica
   */
  private async cleanupByPolicy(policy: RetentionPolicy): Promise<{
    deleted: number;
    errors: Array<{ path: string; error: string }>;
  }> {
    const errors: Array<{ path: string; error: string }> = [];
    let deleted = 0;

    try {
      // Se é subcoleção: iterar sobre tenants
      if (policy.subcollection) {
        const tenantsSnapshot = await this.db.collection('tenants').get();

        for (const tenantDoc of tenantsSnapshot.docs) {
          const tenantId = tenantDoc.id;
          const docsToDelete = await this.getDocumentsToDelete(
            this.db
              .collection('tenants')
              .doc(tenantId)
              .collection(policy.subcollection),
            policy.ttlDays,
            policy.criteria
          );

          for (const docId of docsToDelete) {
            try {
              await this.db
                .collection('tenants')
                .doc(tenantId)
                .collection(policy.subcollection)
                .doc(docId)
                .delete();
              deleted++;
            } catch (error) {
              errors.push({
                path: `tenants/${tenantId}/${policy.subcollection}/${docId}`,
                error: error instanceof Error ? error.message : String(error)
              });
            }
          }
        }
      } else {
        // Coleção raiz
        const docsToDelete = await this.getDocumentsToDelete(
          this.db.collection(policy.collection),
          policy.ttlDays,
          policy.criteria
        );

        for (const docId of docsToDelete) {
          try {
            await this.db.collection(policy.collection).doc(docId).delete();
            deleted++;
          } catch (error) {
            errors.push({
              path: `${policy.collection}/${docId}`,
              error: error instanceof Error ? error.message : String(error)
            });
          }
        }
      }

      return { deleted, errors };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Erro no cleanup de ${policy.collection}: ${errorMsg}`);
    }
  }

  /**
   * Obter documentos que devem ser deletados baseado no TTL
   */
  private async getDocumentsToDelete(
    collection: FirebaseFirestore.CollectionReference | FirebaseFirestore.Query,
    ttlDays: number,
    criteria?: (doc: FirebaseFirestore.DocumentSnapshot) => boolean
  ): Promise<string[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - ttlDays);

    let query: FirebaseFirestore.Query = collection;

    // Adicionar filtro de data se a coleção tiver updatedAt ou createdAt
    query = query.where('updatedAt', '<', admin.firestore.Timestamp.fromDate(cutoffDate));

    const snapshot = await query.get();
    const docsToDelete: string[] = [];

    for (const doc of snapshot.docs) {
      // Aplicar critério adicional se fornecido
      if (!criteria || criteria(doc)) {
        docsToDelete.push(doc.id);
      }
    }

    return docsToDelete;
  }

  /**
   * Cleanup de arquivos antigos no Storage
   */
  private async cleanupStorage(): Promise<{
    deleted: number;
    errors: Array<{ path: string; error: string }>;
  }> {
    const errors: Array<{ path: string; error: string }> = [];
    let deleted = 0;

    try {
      // Nota: Storage bucket cleanup é mais complexo e requer acesso ao bucket
      // Por enquanto, apenas retornamos sucesso
      // Em produção, usar Cloud Storage Transfer Service ou gsutil
      console.log('ℹ️ Storage cleanup: configure via Firebase Console ou gsutil');

      return { deleted, errors };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      errors.push({
        path: 'storage://',
        error: errorMsg
      });
      return { deleted, errors };
    }
  }

  /**
   * Obter informações de retenção para um documento
   */
  async getRetentionInfo(tenantId: string, logId: string): Promise<{
    retentionDays: number;
    expiresAt: Date;
    deletionScheduled: boolean;
  }> {
    const doc = await this.db
      .collection('tenants')
      .doc(tenantId)
      .collection('integration_logs')
      .doc(logId)
      .get();

    if (!doc.exists) {
      throw new Error(`Documento não encontrado: ${tenantId}/integration_logs/${logId}`);
    }

    const data = doc.data();
    const policy = this.retentionPolicies.find(
      p => p.subcollection === 'integration_logs'
    );

    if (!policy) {
      throw new Error('Política de retenção não encontrada');
    }

    const createdAt = data?.createdAt?.toDate() || new Date();
    const expiresAt = new Date(createdAt);
    expiresAt.setDate(expiresAt.getDate() + policy.ttlDays);

    const now = new Date();
    const deletionScheduled = now > expiresAt;

    return {
      retentionDays: policy.ttlDays,
      expiresAt,
      deletionScheduled
    };
  }

  /**
   * Obter estatísticas de retenção
   */
  async getRetentionStats(): Promise<{
    policies: RetentionPolicy[];
    estimatedDocumentsToDelete: number;
    lastCleanup?: Date;
    nextCleanupScheduled?: Date;
  }> {
    let estimatedTotal = 0;

    // Estimar documentos a deletar (sem fazer delete real)
    for (const policy of this.retentionPolicies) {
      try {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - policy.ttlDays);

        if (policy.subcollection) {
          const tenantsSnapshot = await this.db.collection('tenants').get();

          for (const tenantDoc of tenantsSnapshot.docs) {
            const tenantId = tenantDoc.id;
            let query: FirebaseFirestore.Query = this.db
              .collection('tenants')
              .doc(tenantId)
              .collection(policy.subcollection);

            query = query.where(
              'updatedAt',
              '<',
              admin.firestore.Timestamp.fromDate(cutoffDate)
            );

            const snapshot = await query.limit(1).get();
            if (!snapshot.empty) {
              estimatedTotal++;
            }
          }
        }
      } catch (error) {
        console.warn(`Erro ao estimar ${policy.collection}:`, error);
      }
    }

    return {
      policies: this.retentionPolicies,
      estimatedDocumentsToDelete: estimatedTotal,
      lastCleanup: undefined, // TODO: Buscar do metadata
      nextCleanupScheduled: new Date(Date.now() + 24 * 60 * 60 * 1000) // +24h
    };
  }
}

export default new LifecycleManager();
