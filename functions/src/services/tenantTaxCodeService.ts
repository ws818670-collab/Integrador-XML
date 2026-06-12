import * as admin from 'firebase-admin';
import xml2js from 'xml2js';
import type { TaxCodeOverride } from '../types/taxCodeOverride';
import { tenantCollection } from './tenantAccess';

type Environment = 'sandbox' | 'production';

export interface TenantTaxCodeOverride {
  codigoEmpresa?: string;
  codigoContribuinte?: string;
  codigoContribuintes?: string[];
  contribuintePorCnpj?: Record<string, string>;
}

export interface TenantTaxCodeSelection {
  override?: TenantTaxCodeOverride;
  matchedCnpj?: string;
  source: 'company' | 'tenant-default' | 'none';
}

interface TenantTaxCompanyMapping {
  cnpj?: string;
  cnpjs?: string[];
  sandbox?: TenantTaxCodeOverride;
  production?: TenantTaxCodeOverride;
}

interface TenantTaxCodeResolutionContext {
  xmlContent?: string;
  modelo?: '55' | '57';
  operacao?: 0 | 1;
}

interface TenantTaxCodeDocShape {
  cnpj?: string;
  cnpjs?: string[];
  taxComplianceCodes?: {
    sandbox?: TenantTaxCodeOverride;
    production?: TenantTaxCodeOverride;
  };
  taxComplianceCompanies?: TenantTaxCompanyMapping[];
}

function normalizeCnpj(value: unknown): string {
  return String(value || '').replace(/\D/g, '');
}

function compactCodeOverride(input?: TenantTaxCodeOverride): TenantTaxCodeOverride | undefined {
  if (!input) return undefined;

  const codigoEmpresa = String(input.codigoEmpresa || '').trim();
  const codigoContribuinte = String(input.codigoContribuinte || '').trim();
  const codigoContribuintes = Array.isArray(input.codigoContribuintes)
    ? Array.from(new Set(input.codigoContribuintes.map((value) => String(value || '').trim()).filter(Boolean)))
    : [];
  const contribuintePorCnpj = input.contribuintePorCnpj && typeof input.contribuintePorCnpj === 'object'
    ? Object.fromEntries(
        Object.entries(input.contribuintePorCnpj)
          .map(([cnpj, code]) => [normalizeCnpj(cnpj), String(code || '').trim()])
          .filter(([cnpj, code]) => Boolean(cnpj && code))
      )
    : undefined;

  if (!codigoEmpresa && !codigoContribuinte && codigoContribuintes.length === 0 && !contribuintePorCnpj) {
    return undefined;
  }

  return {
    codigoEmpresa: codigoEmpresa || undefined,
    codigoContribuinte: codigoContribuinte || undefined,
    codigoContribuintes: codigoContribuintes.length > 0 ? codigoContribuintes : undefined,
    contribuintePorCnpj,
  };
}

function resolveContributorCode(
  override: TenantTaxCodeOverride,
  matchedCnpj?: string,
  companyCnpjs?: string[]
): string | undefined {
  const normalizedMatchedCnpj = normalizeCnpj(matchedCnpj);
  const contributorByCnpj = override.contribuintePorCnpj || {};

  if (normalizedMatchedCnpj && contributorByCnpj[normalizedMatchedCnpj]) {
    return contributorByCnpj[normalizedMatchedCnpj];
  }

  if (override.codigoContribuinte) {
    return override.codigoContribuinte;
  }

  const contributorList = Array.isArray(override.codigoContribuintes)
    ? override.codigoContribuintes
    : [];

  if (normalizedMatchedCnpj && Array.isArray(companyCnpjs) && companyCnpjs.length > 0 && contributorList.length > 0) {
    const normalizedCompanyCnpjs = companyCnpjs.map(normalizeCnpj);
    const cnpjIndex = normalizedCompanyCnpjs.findIndex((cnpj) => cnpj === normalizedMatchedCnpj);
    if (cnpjIndex >= 0 && contributorList[cnpjIndex]) {
      return contributorList[cnpjIndex];
    }
  }

  return contributorList[0] || undefined;
}

async function extractCandidateCnpjsFromXml(
  xmlContent: string,
  modelo?: '55' | '57',
  operacao?: 0 | 1
): Promise<string[]> {
  const parser = new xml2js.Parser({
    explicitArray: false,
    mergeAttrs: true,
    tagNameProcessors: [xml2js.processors.stripPrefix],
    attrNameProcessors: [xml2js.processors.stripPrefix],
  });

  const parsed = await parser.parseStringPromise(xmlContent);
  const set = new Set<string>();
  const add = (value: unknown) => {
    const cnpj = normalizeCnpj(value);
    if (cnpj) set.add(cnpj);
  };

  if (modelo === '55' || !modelo) {
    const infNFe =
      parsed?.nfeProc?.NFe?.infNFe ||
      parsed?.NFe?.infNFe ||
      parsed?.nfeProc?.infNFe ||
      parsed?.infNFe ||
      null;

    const emitCnpj = infNFe?.emit?.CNPJ || infNFe?.emit?.CPF;
    const destCnpj = infNFe?.dest?.CNPJ || infNFe?.dest?.CPF;

    if (modelo === '55' && operacao === 1) {
      add(emitCnpj);
      add(destCnpj);
    } else {
      add(destCnpj);
      add(emitCnpj);
    }
  }

  if (modelo === '57' || !modelo) {
    const infCte =
      parsed?.cteProc?.CTe?.infCte ||
      parsed?.CTe?.infCte ||
      parsed?.cteProc?.infCte ||
      parsed?.infCte ||
      null;

    const emit = infCte?.emit?.CNPJ || infCte?.emit?.CPF;
    const rem = infCte?.rem?.CNPJ || infCte?.rem?.CPF;
    const dest = infCte?.dest?.CNPJ || infCte?.dest?.CPF;
    const exped = infCte?.exped?.CNPJ || infCte?.exped?.CPF;
    const receb = infCte?.receb?.CNPJ || infCte?.receb?.CPF;

    if (operacao === 0) {
      add(rem);
      add(dest);
      add(emit);
      add(exped);
      add(receb);
    } else {
      add(emit);
      add(rem);
      add(dest);
      add(exped);
      add(receb);
    }
  }

  return Array.from(set);
}

export async function getTenantTaxCodeSelection(
  tenantId: string,
  environment: Environment,
  context?: TenantTaxCodeResolutionContext
): Promise<TenantTaxCodeSelection> {
  const snap = await admin.firestore().collection('tenants').doc(tenantId).get();
  if (!snap.exists) return { source: 'none' };

  const data = snap.data() as TenantTaxCodeDocShape;

  const companies = Array.isArray(data.taxComplianceCompanies)
    ? data.taxComplianceCompanies
    : [];

  if (companies.length > 0) {
    const companyMap = new Map<string, TenantTaxCompanyMapping>();
    for (const company of companies) {
      const normalizedCompanyCnpjs = Array.from(
        new Set(
          [
            normalizeCnpj(company?.cnpj),
            ...((Array.isArray(company?.cnpjs) ? company.cnpjs : []).map((cnpj) => normalizeCnpj(cnpj))),
          ].filter(Boolean)
        )
      );

      for (const key of normalizedCompanyCnpjs) {
        companyMap.set(key, {
          ...company,
          cnpjs: normalizedCompanyCnpjs,
        });
      }
    }

    if (companyMap.size > 0) {
      let candidateCnpjs: string[] = [];

      if (context?.xmlContent) {
        try {
          candidateCnpjs = await extractCandidateCnpjsFromXml(
            context.xmlContent,
            context.modelo,
            context.operacao
          );
        } catch {
          candidateCnpjs = [];
        }
      }

      if (candidateCnpjs.length === 0) {
        candidateCnpjs = [
          ...((Array.isArray(data.cnpjs) ? data.cnpjs : []).map(normalizeCnpj).filter(Boolean)),
          normalizeCnpj(data.cnpj),
        ].filter(Boolean);
      }

      for (const cnpj of candidateCnpjs) {
        const company = companyMap.get(cnpj);
        if (!company) continue;

        const override = compactCodeOverride(company[environment]);
        if (override) {
          const resolvedContributorCode = resolveContributorCode(override, cnpj, company.cnpjs);
          return {
            source: 'company',
            matchedCnpj: cnpj,
            override: {
              ...override,
              codigoContribuinte: resolvedContributorCode,
            },
          };
        }
      }
    }
  }

  const legacyOverride = compactCodeOverride(data?.taxComplianceCodes?.[environment]);
  if (legacyOverride) {
    return {
      source: 'tenant-default',
      override: legacyOverride,
    };
  }

  return { source: 'none' };
}

export async function getTenantTaxCodeOverride(
  tenantId: string,
  environment: Environment,
  context?: TenantTaxCodeResolutionContext
): Promise<TenantTaxCodeOverride | undefined> {
  const selection = await getTenantTaxCodeSelection(tenantId, environment, context);
  return selection.override;
}

function _deepReplaceValues(
  obj: Record<string, unknown>,
  overrideMap: Map<string, string>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string' && overrideMap.has(value)) {
      result[key] = overrideMap.get(value);
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = _deepReplaceValues(value as Record<string, unknown>, overrideMap);
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) =>
        item !== null && typeof item === 'object'
          ? _deepReplaceValues(item as Record<string, unknown>, overrideMap)
          : typeof item === 'string' && overrideMap.has(item)
          ? overrideMap.get(item)
          : item
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function applyOverrides(
  tenantId: string,
  jsonPayload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const snap = await tenantCollection(tenantId, 'taxCodeOverrides').get();
  if (snap.empty) return jsonPayload;

  const overrideMap = new Map<string, string>();
  snap.docs.forEach((doc) => {
    const data = doc.data() as TaxCodeOverride;
    overrideMap.set(data.originalCode, data.customCode);
  });

  return _deepReplaceValues(jsonPayload, overrideMap);
}
