import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as XLSX from 'xlsx';

type Environment = 'sandbox' | 'production';

interface ParsedRow {
  tenantId: string;
  sandbox?: { codigoEmpresa?: string; codigoContribuinte?: string };
  production?: { codigoEmpresa?: string; codigoContribuinte?: string };
}

function normalizeHeader(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function cleanCell(value: unknown): string {
  return String(value ?? '').trim();
}

function findHeaderIndex(headers: string[], aliases: string[]): number {
  const aliasSet = new Set(aliases.map(normalizeHeader));
  return headers.findIndex((h) => aliasSet.has(normalizeHeader(h)));
}

async function resolveTenantId(
  row: any[],
  headerIndex: Record<string, number>,
  tenantsById: Map<string, admin.firestore.QueryDocumentSnapshot>,
  tenantsByIdLower: Map<string, admin.firestore.QueryDocumentSnapshot>,
  tenantsByName: Map<string, admin.firestore.QueryDocumentSnapshot>,
  tenantsByCnpj: Map<string, admin.firestore.QueryDocumentSnapshot>
): Promise<string | null> {
  const rawTenantId = cleanCell(row[headerIndex.tenantId]);
  if (rawTenantId && tenantsById.has(rawTenantId)) {
    return rawTenantId;
  }
  if (rawTenantId && tenantsByIdLower.has(rawTenantId.toLowerCase())) {
    return tenantsByIdLower.get(rawTenantId.toLowerCase())!.id;
  }

  const tenantName = cleanCell(row[headerIndex.tenantName]).toLowerCase();
  if (tenantName && tenantsByName.has(tenantName)) {
    return tenantsByName.get(tenantName)!.id;
  }

  const tenantCnpj = cleanCell(row[headerIndex.tenantCnpj]).replace(/\D/g, '');
  if (tenantCnpj && tenantsByCnpj.has(tenantCnpj)) {
    return tenantsByCnpj.get(tenantCnpj)!.id;
  }

  return null;
}

function parseExcelRows(sheet: XLSX.WorkSheet): any[][] {
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    blankrows: false,
    raw: false,
  }) as any[][];
}

function getEnvironmentPayload(row: any[], indexes: {
  empresa: number;
  contribuinte: number;
}): { codigoEmpresa?: string; codigoContribuinte?: string } | undefined {
  const codigoEmpresa = cleanCell(row[indexes.empresa]);
  const codigoContribuinte = cleanCell(row[indexes.contribuinte]);

  if (!codigoEmpresa && !codigoContribuinte) return undefined;

  return {
    codigoEmpresa: codigoEmpresa || undefined,
    codigoContribuinte: codigoContribuinte || undefined,
  };
}

export const uploadTenantTaxCodeMappingsExcel = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuario nao autenticado');
  }

  const role = request.auth.token?.role;
  if (role !== 'admin') {
    throw new functions.https.HttpsError('permission-denied', 'Apenas admin pode importar parametrizacao');
  }

  const data = request.data as {
    fileName?: string;
    fileContentBase64?: string;
  };

  if (!data?.fileContentBase64) {
    throw new functions.https.HttpsError('invalid-argument', 'fileContentBase64 e obrigatorio');
  }

  const fileBuffer = Buffer.from(data.fileContentBase64, 'base64');
  const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new functions.https.HttpsError('invalid-argument', 'Planilha sem abas');
  }

  const rows = parseExcelRows(workbook.Sheets[firstSheetName]);
  if (rows.length < 2) {
    throw new functions.https.HttpsError('invalid-argument', 'Planilha sem dados para importar');
  }

  const headers = (rows[0] || []).map((h) => String(h || ''));
  const headerIndex = {
    tenantId: findHeaderIndex(headers, ['tenantId', 'clienteId', 'clientId', 'idTenant', 'idCliente']),
    tenantName: findHeaderIndex(headers, ['tenantName', 'nomeTenant', 'nomeCliente', 'cliente']),
    tenantCnpj: findHeaderIndex(headers, ['cnpj', 'tenantCnpj', 'clienteCnpj']),
    codigoEmpresaSbx: findHeaderIndex(headers, ['codigoEmpresaSBX', 'codigoEmpresaSandbox', 'empresaSBX', 'empresaSandbox']),
    codigoContribuinteSbx: findHeaderIndex(headers, ['codigoContribuinteSBX', 'codigoEstabelecimentoSBX', 'contribuinteSBX', 'estabelecimentoSBX']),
    codigoEmpresaPrd: findHeaderIndex(headers, ['codigoEmpresaPRD', 'codigoEmpresaProd', 'empresaPRD', 'empresaProd']),
    codigoContribuintePrd: findHeaderIndex(headers, ['codigoContribuintePRD', 'codigoEstabelecimentoPRD', 'contribuintePRD', 'estabelecimentoPRD']),
  };

  if (
    headerIndex.codigoEmpresaSbx < 0 ||
    headerIndex.codigoContribuinteSbx < 0 ||
    headerIndex.codigoEmpresaPrd < 0 ||
    headerIndex.codigoContribuintePrd < 0
  ) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Colunas obrigatorias nao encontradas. Esperado: codigoEmpresaSBX, codigoContribuinteSBX, codigoEmpresaPRD, codigoContribuintePRD'
    );
  }

  if (headerIndex.tenantId < 0 && headerIndex.tenantName < 0 && headerIndex.tenantCnpj < 0) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Informe ao menos uma coluna de identificacao do cliente: tenantId/clientId, nomeCliente ou cnpj'
    );
  }

  const tenantsSnap = await admin.firestore().collection('tenants').get();
  const tenantsById = new Map<string, admin.firestore.QueryDocumentSnapshot>();
  const tenantsByIdLower = new Map<string, admin.firestore.QueryDocumentSnapshot>();
  const tenantsByName = new Map<string, admin.firestore.QueryDocumentSnapshot>();
  const tenantsByCnpj = new Map<string, admin.firestore.QueryDocumentSnapshot>();

  tenantsSnap.docs.forEach((doc) => {
    tenantsById.set(doc.id, doc);
    tenantsByIdLower.set(doc.id.toLowerCase(), doc);
    const name = String(doc.data().name || '').toLowerCase().trim();
    if (name) tenantsByName.set(name, doc);
    const cnpj = String(doc.data().cnpj || '').replace(/\D/g, '');
    if (cnpj) tenantsByCnpj.set(cnpj, doc);
    const cnpjs = Array.isArray(doc.data().cnpjs) ? doc.data().cnpjs : [];
    cnpjs.forEach((item: unknown) => {
      const normalized = String(item || '').replace(/\D/g, '');
      if (normalized) tenantsByCnpj.set(normalized, doc);
    });
  });

  const parsedRows: ParsedRow[] = [];
  const skipped: Array<{ line: number; reason: string }> = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] || [];

    const tenantId = await resolveTenantId(
      row,
      headerIndex,
      tenantsById,
      tenantsByIdLower,
      tenantsByName,
      tenantsByCnpj
    );
    if (!tenantId) {
      skipped.push({ line: i + 1, reason: 'tenant nao identificado' });
      continue;
    }

    const sandbox = getEnvironmentPayload(row, {
      empresa: headerIndex.codigoEmpresaSbx,
      contribuinte: headerIndex.codigoContribuinteSbx,
    });

    const production = getEnvironmentPayload(row, {
      empresa: headerIndex.codigoEmpresaPrd,
      contribuinte: headerIndex.codigoContribuintePrd,
    });

    if (!sandbox && !production) {
      skipped.push({ line: i + 1, reason: 'sem codigos SBX/PRD' });
      continue;
    }

    parsedRows.push({ tenantId, sandbox, production });
  }

  const byTenant = new Map<string, ParsedRow>();
  parsedRows.forEach((row) => {
    const prev = byTenant.get(row.tenantId);
    if (!prev) {
      byTenant.set(row.tenantId, row);
      return;
    }

    byTenant.set(row.tenantId, {
      tenantId: row.tenantId,
      sandbox: {
        ...(prev.sandbox || {}),
        ...(row.sandbox || {}),
      },
      production: {
        ...(prev.production || {}),
        ...(row.production || {}),
      },
    });
  });

  const entries = Array.from(byTenant.entries());
  const updatedTenants: string[] = [];
  const BATCH_SIZE = 500;

  const buildUpdatePayload = (row: ParsedRow): Record<string, unknown> => {
    const updatePayload: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      'taxComplianceCodes.updatedBy': request.auth!.uid,
      'taxComplianceCodes.updatedFrom': 'excel',
      'taxComplianceCodes.updatedSourceFile': data.fileName || 'import.xlsx',
      'taxComplianceCodes.updatedAt': admin.firestore.FieldValue.serverTimestamp(),
    };

    const applyEnv = (
      env: Environment,
      payload?: { codigoEmpresa?: string; codigoContribuinte?: string }
    ) => {
      if (!payload) return;
      if (payload.codigoEmpresa) {
        updatePayload[`taxComplianceCodes.${env}.codigoEmpresa`] = payload.codigoEmpresa;
      }
      if (payload.codigoContribuinte) {
        updatePayload[`taxComplianceCodes.${env}.codigoContribuinte`] = payload.codigoContribuinte;
      }
      updatePayload[`taxComplianceCodes.${env}.source`] = 'excel';
      updatePayload[`taxComplianceCodes.${env}.updatedAt`] = admin.firestore.FieldValue.serverTimestamp();
    };

    applyEnv('sandbox', row.sandbox);
    applyEnv('production', row.production);

    return updatePayload;
  };

  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const chunk = entries.slice(i, i + BATCH_SIZE);
    const batch = admin.firestore().batch();
    for (const [tenantId, row] of chunk) {
      batch.update(admin.firestore().collection('tenants').doc(tenantId), buildUpdatePayload(row));
      updatedTenants.push(tenantId);
    }
    await batch.commit();
  }

  return {
    success: true,
    imported: updatedTenants.length,
    skipped: skipped.length,
    updatedTenants,
    skippedLines: skipped.slice(0, 20),
  };
});
