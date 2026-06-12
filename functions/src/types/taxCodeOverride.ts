import * as admin from 'firebase-admin';

/**
 * Override de código fiscal definido pelo tenant.
 *
 * Path Firestore: /tenants/{tenantId}/taxCodeOverrides/{originalCode}
 * O document ID É o originalCode — garante unicidade por design.
 * Acesso: tenantDoc(tenantId, 'taxCodeOverrides', originalCode)
 */
export interface TaxCodeOverride {
  originalCode: string;
  customCode: string;
  description?: string;
  updatedAt: admin.firestore.Timestamp;
  updatedBy: string;
}
