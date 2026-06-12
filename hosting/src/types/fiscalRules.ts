/**
 * Versão de regra fiscal — interface frontend.
 *
 * Idêntica ao backend exceto que Timestamp é representado como Date
 * após normalização via normalizeDateField() ao ler do Firestore.
 *
 * Path Firestore: /tenants/{tenantId}/rules/{model}/versions/{versionId}
 */
export interface FiscalRuleVersion {
  id: string;
  tenantId: string;
  model: '55' | '57';
  version: string;
  active: boolean;
  deprecated: boolean;
  appliedCount: number;
  createdAt: Date;
  deprecatedAt?: Date;
  rollbackReason?: string;
}
