import * as admin from 'firebase-admin';

type Environment = 'sandbox' | 'production';

export interface TenantTaxCodeOverride {
  codigoEmpresa?: string;
  codigoContribuinte?: string;
}

interface TenantTaxCodeDocShape {
  taxComplianceCodes?: {
    sandbox?: TenantTaxCodeOverride;
    production?: TenantTaxCodeOverride;
  };
}

export async function getTenantTaxCodeOverride(
  tenantId: string,
  environment: Environment
): Promise<TenantTaxCodeOverride | undefined> {
  const snap = await admin.firestore().collection('tenants').doc(tenantId).get();
  if (!snap.exists) return undefined;

  const data = snap.data() as TenantTaxCodeDocShape;
  const override = data?.taxComplianceCodes?.[environment];

  if (!override) return undefined;

  const codigoEmpresa = String(override.codigoEmpresa || '').trim();
  const codigoContribuinte = String(override.codigoContribuinte || '').trim();

  if (!codigoEmpresa && !codigoContribuinte) return undefined;

  return {
    codigoEmpresa: codigoEmpresa || undefined,
    codigoContribuinte: codigoContribuinte || undefined,
  };
}
