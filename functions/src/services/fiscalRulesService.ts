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
    const batch = db.batch();
    const versionsRef = this._versionsRef(tenantId, model);

    const activeSnap = await versionsRef.where('active', '==', true).get();
    activeSnap.docs.forEach((doc) => {
      batch.update(doc.ref, { active: false });
    });

    const targetRef = versionsRef.doc(versionId);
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
    const versionsRef = this._versionsRef(tenantId, model);

    const activeSnap = await versionsRef.where('active', '==', true).get();
    if (activeSnap.empty) {
      throw new Error('Nenhuma versão ativa para fazer rollback');
    }
    const currentActiveDoc = activeSnap.docs[0];

    const allSnap = await versionsRef.orderBy('createdAt', 'desc').get();
    const previousDoc = allSnap.docs.find(
      (doc) => doc.id !== currentActiveDoc.id && !doc.data()['deprecated']
    );
    if (!previousDoc) {
      throw new Error('Nenhuma versão anterior não-deprecada disponível para rollback');
    }

    const db = admin.firestore();
    const batch = db.batch();
    batch.update(currentActiveDoc.ref, { active: false, rollbackReason });
    batch.update(previousDoc.ref, { active: true });
    await batch.commit();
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
