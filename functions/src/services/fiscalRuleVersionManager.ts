/**
 * Serviço de Versionamento de Regras Fiscais
 * 
 * Responsabilidades:
 * - Gerenciar múltiplas versões de regras
 * - Registrar qual versão foi usada em cada integração
 * - Controlar ativação/desativação de versões
 * - Permitir rollback seguro
 * - Manter histórico completo
 */

import * as admin from 'firebase-admin';

export interface FiscalRuleVersion {
  id: string;
  version: string;
  modelo: '55' | '57';
  description: string;
  rules: Record<string, unknown>;
  active: boolean;
  deprecated: boolean;
  createdAt: Date;
  createdBy: string;
  appliedCount: number;
  lastAppliedAt?: Date;
  notes?: string;
}

export interface RuleApplicationRecord {
  integrationId: string;
  tenantId: string;
  clientId: string;
  modelo: '55' | '57';
  ruleVersion: string;
  appliedAt: Date;
  appliedBy: string;
  xmlFileName: string;
  result: 'success' | 'failed';
  errorDescription?: string;
}

export interface RollbackRequest {
  integrationId: string;
  fromVersion: string;
  toVersion: string;
  reason: string;
  requestedBy: string;
  requiredApproval?: boolean;
}

export class FiscalRuleVersionManager {
  private db: FirebaseFirestore.Firestore;
  private readonly VERSIONS_COLLECTION = 'fiscal_rule_versions';
  private readonly APPLICATIONS_COLLECTION = 'rule_applications';
  private readonly ROLLBACK_HISTORY = 'rollback_history';

  constructor() {
    this.db = admin.firestore();
  }

  /**
   * Criar nova versão de regra fiscal
   */
  async createRuleVersion(
    tenantId: string,
    modelo: '55' | '57',
    version: string,
    rules: Record<string, unknown>,
    description: string,
    createdBy: string,
    notes?: string
  ): Promise<FiscalRuleVersion> {
    try {
      const newVersion: FiscalRuleVersion = {
        id: `${modelo}-v${version}-${Date.now()}`,
        version,
        modelo,
        description,
        rules,
        active: false,
        deprecated: false,
        createdAt: new Date(),
        createdBy,
        appliedCount: 0,
        notes
      };

      const documentId = `${modelo}_${version}`;
      await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .doc(documentId)
        .set(newVersion);

      console.log(
        `✅ Versão de regra criada: ${modelo}-${version}`
      );

      return newVersion;
    } catch (error) {
      console.error('❌ Erro ao criar versão:', error);
      throw error;
    }
  }

  /**
   * Ativar versão de regra
   */
  async activateRuleVersion(
    tenantId: string,
    modelo: '55' | '57',
    version: string,
    activatedBy: string
  ): Promise<void> {
    try {
      const batch = this.db.batch();

      // Desativar versão anterior
      const activeSnapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .where('modelo', '==', modelo)
        .where('active', '==', true)
        .get();

      activeSnapshot.docs.forEach(doc => {
        batch.update(doc.ref, { active: false });
      });

      // Ativar nova versão
      const newVersionRef = this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .doc(`${modelo}_${version}`);

      batch.update(newVersionRef, {
        active: true,
        activatedAt: new Date(),
        activatedBy
      });

      await batch.commit();

      console.log(
        `✅ Versão ativada: ${modelo}-${version} (ativado por ${activatedBy})`
      );
    } catch (error) {
      console.error('❌ Erro ao ativar versão:', error);
      throw error;
    }
  }

  /**
   * Obter versão ativa para modelo específico
   */
  async getActiveVersion(
    tenantId: string,
    modelo: '55' | '57'
  ): Promise<FiscalRuleVersion | null> {
    try {
      const snapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .where('modelo', '==', modelo)
        .where('active', '==', true)
        .limit(1)
        .get();

      if (snapshot.empty) {
        return null;
      }

      return snapshot.docs[0].data() as FiscalRuleVersion;
    } catch (error) {
      console.error('❌ Erro ao obter versão ativa:', error);
      throw error;
    }
  }

  /**
   * Registrar aplicação de regra
   */
  async recordRuleApplication(
    tenantId: string,
    record: RuleApplicationRecord
  ): Promise<void> {
    try {
      const docId = `${record.integrationId}_${Date.now()}`;

      await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.APPLICATIONS_COLLECTION)
        .doc(docId)
        .set({
          ...record,
          appliedAt: new Date()
        });

      // Incrementar contador de aplicações
      const versionRef = this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .doc(`${record.modelo}_${record.ruleVersion}`);

      await versionRef.update({
        appliedCount: admin.firestore.FieldValue.increment(1),
        lastAppliedAt: new Date()
      });

      console.log(
        `✅ Aplicação registrada: ${record.integrationId} com versão ${record.ruleVersion}`
      );
    } catch (error) {
      console.error('❌ Erro ao registrar aplicação:', error);
      throw error;
    }
  }

  /**
   * Listar todos as versões de uma modelo
   */
  async listVersions(
    tenantId: string,
    modelo: '55' | '57'
  ): Promise<FiscalRuleVersion[]> {
    try {
      const snapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .where('modelo', '==', modelo)
        .orderBy('createdAt', 'desc')
        .get();

      return snapshot.docs.map(doc => doc.data() as FiscalRuleVersion);
    } catch (error) {
      console.error('❌ Erro ao listar versões:', error);
      throw error;
    }
  }

  /**
   * Obter versão específica
   */
  async getVersionById(
    tenantId: string,
    modelo: '55' | '57',
    version: string
  ): Promise<FiscalRuleVersion | null> {
    try {
      const doc = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .doc(`${modelo}_${version}`)
        .get();

      if (!doc.exists) {
        return null;
      }

      return doc.data() as FiscalRuleVersion;
    } catch (error) {
      console.error('❌ Erro ao obter versão:', error);
      throw error;
    }
  }

  /**
   * Obter histórico de aplicações de uma integração
   */
  async getApplicationHistory(
    tenantId: string,
    integrationId: string
  ): Promise<RuleApplicationRecord[]> {
    try {
      const snapshot = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.APPLICATIONS_COLLECTION)
        .where('integrationId', '==', integrationId)
        .orderBy('appliedAt', 'desc')
        .get();

      return snapshot.docs.map(doc => doc.data() as RuleApplicationRecord);
    } catch (error) {
      console.error('❌ Erro ao obter histórico:', error);
      throw error;
    }
  }

  /**
   * Iniciar rollback de versão
   */
  async requestRollback(
    tenantId: string,
    rollbackRequest: RollbackRequest
  ): Promise<{ requestId: string; status: 'pending' | 'approved' }> {
    try {
      const requestId = `rollback_${Date.now()}`;

      const rollbackDoc = {
        ...rollbackRequest,
        requestId,
        status: rollbackRequest.requiredApproval ? 'pending' : 'approved',
        requestedAt: new Date(),
        approvedAt: rollbackRequest.requiredApproval ? null : new Date(),
        approvedBy: rollbackRequest.requiredApproval ? null : rollbackRequest.requestedBy
      };

      await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.ROLLBACK_HISTORY)
        .doc(requestId)
        .set(rollbackDoc);

      // Se não precisa aprovação, executar imediatamente
      if (!rollbackRequest.requiredApproval) {
        await this.executeRollback(tenantId, requestId);
      }

      console.log(
        `✅ Rollback solicitado: ${rollbackRequest.fromVersion} → ${rollbackRequest.toVersion}`
      );

      return {
        requestId,
        status: rollbackRequest.requiredApproval ? 'pending' : 'approved'
      };
    } catch (error) {
      console.error('❌ Erro ao solicitar rollback:', error);
      throw error;
    }
  }

  /**
   * Executar rollback aprovado
   */
  async executeRollback(tenantId: string, rollbackRequestId: string): Promise<void> {
    try {
      const rollbackDoc = await this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.ROLLBACK_HISTORY)
        .doc(rollbackRequestId)
        .get();

      if (!rollbackDoc.exists) {
        throw new Error(`Rollback request not found: ${rollbackRequestId}`);
      }

      const request = rollbackDoc.data() as any;

      // Obter informações da versão anterior
      const fromVersionKeyParts = request.fromVersion.split('-');
      const modelo = fromVersionKeyParts[0] as '55' | '57';
      const toVersion = request.toVersion;

      // Ativar versão anterior
      await this.activateRuleVersion(tenantId, modelo, toVersion, request.requestedBy);

      // Atualizar status do rollback
      await rollbackDoc.ref.update({
        status: 'completed',
        completedAt: new Date(),
        completedBy: request.requestedBy
      });

      console.log(`✅ Rollback executado com sucesso: ${rollbackRequestId}`);
    } catch (error) {
      console.error('❌ Erro ao executar rollback:', error);
      throw error;
    }
  }

  /**
   * Obter estatísticas de versão
   */
  async getVersionStats(
    tenantId: string,
    modelo: '55' | '57'
  ): Promise<{
    totalVersions: number;
    activeVersion: FiscalRuleVersion | null;
    deprecatedCount: number;
    totalApplications: number;
    lastUpdate: Date | null;
  }> {
    try {
      const allVersions = await this.listVersions(tenantId, modelo);
      const activeVersion = await this.getActiveVersion(tenantId, modelo);

      const totalApplications = allVersions.reduce(
        (sum, v) => sum + (v.appliedCount || 0),
        0
      );

      return {
        totalVersions: allVersions.length,
        activeVersion,
        deprecatedCount: allVersions.filter(v => v.deprecated).length,
        totalApplications,
        lastUpdate: allVersions[0]?.createdAt || null
      };
    } catch (error) {
      console.error('❌ Erro ao obter estatísticas:', error);
      throw error;
    }
  }

  /**
   * Marcar versão como deprecated
   */
  async deprecateVersion(
    tenantId: string,
    modelo: '55' | '57',
    version: string,
    reason: string,
    deprecatedBy: string
  ): Promise<void> {
    try {
      const versionRef = this.db
        .collection('tenants')
        .doc(tenantId)
        .collection(this.VERSIONS_COLLECTION)
        .doc(`${modelo}_${version}`);

      await versionRef.update({
        deprecated: true,
        deprecationReason: reason,
        deprecatedAt: new Date(),
        deprecatedBy
      });

      console.log(
        `✅ Versão marcada como deprecated: ${modelo}-${version}`
      );
    } catch (error) {
      console.error('❌ Erro ao deprecate versão:', error);
      throw error;
    }
  }
}

export default new FiscalRuleVersionManager();
