import * as admin from 'firebase-admin';

/**
 * Versão de regra fiscal por modelo de documento (NFe/CTe).
 *
 * Path Firestore: /tenants/{tenantId}/rules/{model}/versions/{versionId}
 * Construção: tenantCollection(tenantId, 'rules').doc(model).collection('versions')
 *
 * Invariante: apenas um documento com active: true pode existir por {tenantId}/{model}.
 * Essa invariante é garantida exclusivamente por FiscalRulesService — nunca por escrita direta.
 */
export interface FiscalRuleVersion {
  id: string;
  tenantId: string;
  model: '55' | '57';
  version: string;
  createdBy: string;
  active: boolean;
  deprecated: boolean;
  appliedCount: number;
  createdAt: admin.firestore.Timestamp;
  deprecatedAt?: admin.firestore.Timestamp;
  rollbackReason?: string;
}
