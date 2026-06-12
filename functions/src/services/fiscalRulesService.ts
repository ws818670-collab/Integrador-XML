import * as admin from 'firebase-admin';
import type { FiscalRuleVersion } from '../types/fiscalRules';
import { tenantCollection } from './tenantAccess';

class _FiscalRulesService {
  private _versionsRef(tenantId: string, model: '55' | '57') {
    return tenantCollection(tenantId, 'rules').doc(model).collection('versions');
  }

  async createVersion(
    tenantId: string,
    model: '55' | '57',
    version: string,
    createdBy: string
  ): Promise<FiscalRuleVersion> {
    const now = admin.firestore.Timestamp.now();
    const ref = this._versionsRef(tenantId, model).doc();
    const data: FiscalRuleVersion = {
      id: ref.id,
      tenantId,
      model,
      version,
      createdBy,
      active: false,
      deprecated: false,
      appliedCount: 0,
      createdAt: now,
    };
    await ref.set(data);
    return data;
  }

  async activateVersion(
    tenantId: string,
    model: '55' | '57',
    versionId: string
  ): Promise<void> {
    const db = admin.firestore();
    const versionsRef = this._versionsRef(tenantId, model);
    const targetRef = versionsRef.doc(versionId);

    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      throw new Error(`Versão ${versionId} não encontrada`);
    }
    if ((targetSnap.data() as FiscalRuleVersion).deprecated) {
      throw new Error(`Versão ${versionId} está deprecada e não pode ser ativada`);
    }

    const batch = db.batch();
    const activeSnap = await versionsRef.where('active', '==', true).get();
    activeSnap.docs.forEach((doc) => {
      batch.update(doc.ref, { active: false });
    });
    batch.update(targetRef, { active: true });
    await batch.commit();
  }

  async deprecateVersion(
    tenantId: string,
    model: '55' | '57',
    versionId: string
  ): Promise<void> {
    const ref = this._versionsRef(tenantId, model).doc(versionId);
    await ref.update({
      deprecated: true,
      deprecatedAt: admin.firestore.Timestamp.now(),
    });
  }

  async rollback(
    tenantId: string,
    model: '55' | '57',
    rollbackReason: string
  ): Promise<void> {
    const db = admin.firestore();
    const versionsRef = this._versionsRef(tenantId, model);

    await db.runTransaction(async (t) => {
      const activeSnap = await t.get(versionsRef.where('active', '==', true));
      if (activeSnap.empty) {
        throw new Error('Nenhuma versão ativa para fazer rollback');
      }
      const currentActiveDoc = activeSnap.docs[0];

      const allSnap = await t.get(versionsRef.orderBy('createdAt', 'desc'));
      const previousDoc = allSnap.docs.find(
        (doc) => doc.id !== currentActiveDoc.id && !doc.data()['deprecated']
      );
      if (!previousDoc) {
        throw new Error('Nenhuma versão anterior não-deprecada disponível para rollback');
      }

      t.update(currentActiveDoc.ref, { active: false, rollbackReason });
      t.update(previousDoc.ref, { active: true });
    });
  }

  async getActiveVersion(
    tenantId: string,
    model: '55' | '57'
  ): Promise<FiscalRuleVersion | null> {
    const snap = await this._versionsRef(tenantId, model)
      .where('active', '==', true)
      .limit(1)
      .get();
    if (snap.empty) return null;
    return snap.docs[0].data() as FiscalRuleVersion;
  }

  async listVersions(
    tenantId: string,
    model: '55' | '57'
  ): Promise<FiscalRuleVersion[]> {
    const snap = await this._versionsRef(tenantId, model)
      .orderBy('createdAt', 'desc')
      .get();
    return snap.docs.map((doc) => doc.data() as FiscalRuleVersion);
  }
}

export const FiscalRulesService = new _FiscalRulesService();
