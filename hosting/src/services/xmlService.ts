import { httpsCallable } from 'firebase/functions';
import { functions, firestore } from '../firebase-config';
import { doc, getDoc, collection, query, orderBy, limit, getDocs, startAfter, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { ensureSignedIn } from './authService';
import { getCache, setCache } from '../utils/cache';

function normalizeDateField(value: unknown): string {
  if (!value) return '';
  const toIso = (d: Date) => {
    const t = d.getTime();
    return Number.isFinite(t) ? d.toISOString() : '';
  };
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
  }
  if (typeof value === 'number') return toIso(new Date(value));
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj['toDate'] === 'function') return toIso((obj['toDate'] as () => Date)());
    if (typeof obj['_seconds'] === 'number') {
      return toIso(new Date(obj['_seconds'] * 1000 + ((obj['_nanoseconds'] as number) || 0) / 1_000_000));
    }
    if (typeof obj['seconds'] === 'number') {
      return toIso(new Date(obj['seconds'] * 1000 + ((obj['nanoseconds'] as number) || 0) / 1_000_000));
    }
  }
  return toIso(new Date(value as never));
}

export interface ProcessXMLRequest {
  tenantId: string;
  modelo: '55' | '57';
  filePath: string;
  operacao?: 0 | 1;
  environment: 'sandbox' | 'production';
  clientName?: string;
  clientId?: string;
}

export interface ProcessXMLResponse {
  success: boolean;
  integrationId?: string;
  correlationId?: string;
  status?: string;
  errors?: string[];
  logs?: string[];
}

export interface ManualStatusCheckResponse {
  success: boolean;
  logId: string;
  httpStatus: number;
  integrationStatus: string;
  message: string;
  details?: string;
}

export interface IntegrationLog {
  id: string;
  tenantId?: string;
  fileName: string;
  modelo: string;
  status: 'pending' | 'processing' | 'success' | 'failed' | 'PENDING' | 'PROCESSING' | 'SENT' | 'confirmed' | 'rejected' | 'FAILED' | 'RETRYING' | string;
  environment?: 'sandbox' | 'production';
  correlationId?: string;
  integrationId?: string;
  numero?: string;
  serie?: string;
  chaveAcesso?: string;
  error?: string;
  errorMessage?: string;
  mappingRuleVersion?: string;
  processedAt?: string;
  retryCount?: number;
  processLogs?: string[];
  jsonFileName?: string;
  jsonData?: Record<string, any>;  // JSON processado
  responseFileName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AvalaraCredentials {
  clientId: string;
  environment: 'sandbox' | 'production';
  hasSecret?: boolean; // Flag indicando que secret existe no Secret Manager
  savedAt?: string;
  validated?: boolean;
}

/**
 * Envia arquivo XML para processamento manual
 * Credenciais são buscadas do Firestore + Secret Manager pelo backend
 */
export async function processXMLManual(
  tenantId: string,
  filePath: string,
  modelo: '55' | '57',
  environment: 'sandbox' | 'production' = 'sandbox',
  operacao?: 0 | 1,
  clientName?: string,
  clientIdParam?: string
): Promise<ProcessXMLResponse> {
  try {
    await ensureSignedIn();
    const processXML = httpsCallable<ProcessXMLRequest, ProcessXMLResponse>(
      functions,
      'processXMLManual'
    );

    const result = await processXML({
      tenantId,
      filePath,
      modelo,
      environment, // Backend busca credenciais com tenantId + environment
      operacao,
      clientName,
      clientId: clientIdParam
    });

    return result.data;
  } catch (error: any) {
    console.error('Erro ao processar XML:', error);
    
    // Se o erro contém logs no details, retorna eles
    if (error.details?.logs) {
      return {
        success: false,
        errors: [error.message || 'Erro ao processar'],
        logs: error.details.logs,
        correlationId: error.details.correlationId
      };
    }
    
    throw new Error(
      error instanceof Error ? error.message : 'Erro ao processar XML'
    );
  }
}

/**
 * Fluxo completo: Upload XML + Processamento
 * Credenciais buscadas automaticamente do Secret Manager pelo backend
 */
export async function processXMLWithFirestoreCredentials(
  tenantId: string,
  xmlFile: File,
  modelo: '55' | '57',
  environment: 'sandbox' | 'production' = 'sandbox'
): Promise<ProcessXMLResponse> {
  try {
    // 1. Garantir autenticação
    await ensureSignedIn();

    // 2. Verificar se credenciais existem no Firestore (metadata)
    const credDoc = await getDoc(doc(firestore, 'tenants', tenantId, 'credentials', environment));
    if (!credDoc.exists()) {
      throw new Error('❌ Credenciais não encontradas. Insira e valide as credenciais primeiro.');
    }

    const credMetadata = credDoc.data() as AvalaraCredentials;
    if (!credMetadata.hasSecret) {
      throw new Error('❌ clientSecret não encontrado. Configure as credenciais novamente.');
    }

    // 3. Ler conteúdo do XML
    console.log(`📤 Lendo arquivo: ${xmlFile.name}`);
    const xmlContent = await readXMLFile(xmlFile);
    console.log(`✅ XML lido (${xmlContent.length} caracteres)`);

    // 4. Fazer upload do XML para Storage (com tenant isolation)
    console.log(`📤 Fazendo upload para Storage...`);
    const filePath = await uploadXMLToStorage(xmlContent, xmlFile.name, modelo, tenantId);
    console.log(`✅ Arquivo enviado para: ${filePath}`);

    // 5. Chamar função de processamento (backend busca secret automaticamente)
    console.log(`🔄 Enviando para processamento...`);
    const response = await processXMLManual(tenantId, filePath, modelo, environment);

    return response;
  } catch (error: any) {
    console.error('Erro no fluxo completo:', error);
    
    // Se o erro contém logs no details, retorna eles
    if (error.details?.logs) {
      return {
        success: false,
        errors: [error.message || 'Erro ao processar'],
        logs: error.details.logs
      };
    }
    
    throw new Error(
      error instanceof Error ? error.message : 'Erro ao processar XML'
    );
  }
}

/**
 * Faz upload do XML no Storage e retorna o filePath.
 * O backend espera o caminho dentro do bucket.
 * Com tenant: {tenantId}/nfe-55/arquivo.xml
 * Legacy: nfe-55/arquivo.xml
 */
export async function uploadXMLToStorage(
  xmlContent: string,
  fileName: string,
  modelo: '55' | '57',
  tenantId?: string
): Promise<string> {
  await ensureSignedIn();
  const uploadXML = httpsCallable<
    { modelo: '55' | '57'; fileName: string; content: string; tenantId?: string },
    { success: boolean; filePath: string }
  >(functions, 'uploadXML');

  const result = await uploadXML({
    modelo,
    fileName,
    content: xmlContent,
    tenantId
  });

  if (!result.data?.success || !result.data?.filePath) {
    throw new Error('Falha ao fazer upload do XML');
  }

  return result.data.filePath;
}

/**
 * Fluxo Story 3.5: uploadXML (Story 3.1) → logId → processXMLDirect (Story 3.2)
 */
export async function uploadAndProcessXML(params: {
  file: File;
  modelo: '55' | '57';
  tenantId: string;
  environment: 'sandbox' | 'production';
  operacao?: 0 | 1;
}): Promise<{ success: boolean; logId: string; integrationId?: string }> {
  await ensureSignedIn();

  const content = await params.file.text();

  const uploadFn = httpsCallable<
    { modelo: '55' | '57'; fileName: string; content: string; tenantId: string; environment: string },
    { success: boolean; logId: string; filePath: string }
  >(functions, 'uploadXML');

  const uploadResult = await uploadFn({
    modelo: params.modelo,
    fileName: params.file.name,
    content,
    tenantId: params.tenantId,
    environment: params.environment,
  });

  if (!uploadResult.data?.success || !uploadResult.data?.logId) {
    throw new Error(`Falha no upload: ${params.file.name}`);
  }

  const { logId } = uploadResult.data;

  const processFn = httpsCallable<
    { tenantId: string; logId: string; environment?: string; operacao?: number },
    { success: boolean; integrationId?: string }
  >(functions, 'processXMLDirect');

  const processResult = await processFn({
    tenantId: params.tenantId,
    logId,
    environment: params.environment,
    ...(params.operacao !== undefined ? { operacao: params.operacao } : {}),
  });

  return {
    success: processResult.data?.success ?? false,
    logId,
    integrationId: processResult.data?.integrationId,
  };
}

/**
 * Lê arquivo XML e retorna seu conteúdo como string
 */
export async function readXMLFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        resolve(content);
      } else {
        reject(new Error('Falha ao ler o arquivo XML'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Erro ao ler o arquivo'));
    };
    reader.readAsText(file);
  });
}

/**
 * Detecta o modelo de documento (55 ou 57) a partir do conteúdo XML
 */
export function detectXMLModelo(xmlContent: string): '55' | '57' | null {
  try {
    // Normalizar - remover espaços extras e converter para uppercase para busca
    const normalized = xmlContent.trim().toUpperCase();
    
    // Procura por NFe (modelo 55)
    if (
      normalized.includes('<NFE>') || 
      normalized.includes('VRSAONF="5.5"') ||
      normalized.includes('VERSAONF="5.5"') ||
      normalized.includes('MOD>55') ||
      normalized.includes('MOD="55"') ||
      xmlContent.includes('<mod>55') ||
      xmlContent.includes('<NFe') ||
      xmlContent.includes('nfeProc')
    ) {
      return '55';
    }
    
    // Procura por CTe (modelo 57)
    if (
      normalized.includes('<CTE>') || 
      normalized.includes('VERSAOCTE') ||
      normalized.includes('MOD>57') ||
      normalized.includes('MOD="57"') ||
      xmlContent.includes('<mod>57') ||
      xmlContent.includes('<CTe') ||
      xmlContent.includes('cteProc')
    ) {
      return '57';
    }
    
    return null;
  } catch {
    return null;
  }
}

/**
 * Valida se o arquivo é um XML válido
 */
export function isValidXML(content: string): boolean {
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(content, 'text/xml');
    
    // Verifica se há erro de parsing
    if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
      return false;
    }

    // Verifica se tem elementos raiz válidos
    const rootElement = xmlDoc.documentElement;
    return (
      rootElement.tagName === 'NFe' ||
      rootElement.tagName === 'CTe' ||
      rootElement.tagName === 'nfeProc' ||
      rootElement.tagName === 'cteProc'
    );
  } catch {
    return false;
  }
}

/**
 * Busca logs de integrações do backend
 * Com cache de 2 minutos
 */
export async function fetchIntegrationLogs(
  tenantId: string,
  filters?: {
    status?: string;
    modelo?: string;
    environment?: 'sandbox' | 'production';
    limit?: number;
  },
  forceRefresh?: boolean  // Novo parâmetro para ignorar cache
): Promise<IntegrationLog[]> {
  try {
    await ensureSignedIn();
    
    // Gerar chave de cache única baseada nos filtros
    const cacheKey = `logs_${tenantId}_${filters?.status || 'all'}_${filters?.modelo || 'all'}_${filters?.environment || 'all'}_${filters?.limit || 'default'}`;
    
    // Se forceRefresh = true, ignora o cache
    if (!forceRefresh) {
      const cached = getCache<IntegrationLog[]>(cacheKey);
      
      if (cached) {
        console.log('📦 Logs carregados do cache');
        return cached;
      }
    } else {
      console.log('🔄 Forçando atualização dos logs (ignorando cache)');
    }

    const getLogs = httpsCallable<
      { tenantId: string; status?: string; modelo?: string; environment?: 'sandbox' | 'production'; limit?: number },
      { success: boolean; logs: IntegrationLog[] }
    >(functions, 'getLogs');

    const result = await getLogs({
      tenantId,
      status: filters?.status,
      modelo: filters?.modelo,
      environment: filters?.environment,
      limit: filters?.limit
    });

    const normalizeDate = normalizeDateField;

    console.log('📋 Logs recebidos do backend:', result.data.logs?.length || 0);
    result.data.logs?.forEach((log, idx) => {
      console.log(`📄 Log ${idx}:`, {
        fileName: (log as IntegrationLog).fileName,
        jsonFileName: (log as IntegrationLog).jsonFileName,
        createdAt: (log as IntegrationLog).createdAt,
        createdAtType: typeof (log as IntegrationLog).createdAt
      });
    });

    const logs = (result.data.logs || []).map((log) => ({
      ...log,
      createdAt: normalizeDate((log as IntegrationLog).createdAt),
      updatedAt: normalizeDate((log as IntegrationLog).updatedAt)
    }));

    // Cache por 2 minutos (120000ms)
    setCache(cacheKey, logs, 120000);
    console.log('✅ Logs salvos no cache');

    return logs;
  } catch (error) {
    console.error('Erro ao buscar logs:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Erro ao buscar logs'
    );
  }
}

export async function fetchAllLogsForExport(tenantId: string): Promise<IntegrationLog[]> {
  await ensureSignedIn();
  const PAGE_SIZE = 1000;
  const allDocs: IntegrationLog[] = [];
  let lastDoc: QueryDocumentSnapshot<DocumentData> | undefined;

  while (true) {
    const logsRef = collection(firestore, 'tenants', tenantId, 'integration_logs');
    const constraints = lastDoc
      ? [orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(PAGE_SIZE)]
      : [orderBy('createdAt', 'desc'), limit(PAGE_SIZE)];
    const q = query(logsRef, ...constraints);
    const snapshot = await getDocs(q);

    for (const d of snapshot.docs) {
      const data = d.data();
      allDocs.push({
        id: d.id,
        ...data,
        createdAt: normalizeDateField(data['createdAt']),
        updatedAt: normalizeDateField(data['updatedAt']),
      } as IntegrationLog);
    }

    if (snapshot.docs.length < PAGE_SIZE) break;
    lastDoc = snapshot.docs[snapshot.docs.length - 1];
  }

  return allDocs;
}

export async function deleteIntegrationLogs(
  tenantId: string,
  logIds: string[]
): Promise<{ success: boolean; deleted: number }> {
  await ensureSignedIn();
  const callable = httpsCallable<
    { tenantId: string; logIds: string[] },
    { success: boolean; deleted: number }
  >(functions, 'deleteIntegrationLogs');
  const result = await callable({ tenantId, logIds });
  return result.data;
}

export async function checkIntegrationStatusManual(
  tenantId: string,
  logId: string
): Promise<ManualStatusCheckResponse> {
  await ensureSignedIn();

  const callable = httpsCallable<
    { tenantId: string; logId: string },
    ManualStatusCheckResponse
  >(functions, 'checkIntegrationStatusManual');

  const result = await callable({ tenantId, logId });
  return result.data;
}

/**
 * Retorna o conteúdo de um arquivo JSON do Storage
 */
export async function getStorageFileContent(filePath: string): Promise<string> {
  try {
    console.log('🔍 Buscando arquivo no Storage:', filePath);
    await ensureSignedIn();
    
    const getSignedUrl = httpsCallable<
      { filePath: string },
      { success: boolean; content: string }
    >(functions, 'getSignedUrl');
    
    const result = await getSignedUrl({ filePath });
    
    if (!result.data?.success || !result.data?.content) {
      throw new Error('Falha ao ler conteúdo do arquivo');
    }
    
    console.log('✅ Conteúdo do arquivo lido com sucesso');
    return result.data.content;
  } catch (error) {
    console.error('❌ Erro ao ler arquivo do Storage:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Erro ao ler arquivo'
    );
  }
}

/**
 * Busca URL de download do JSON enviado ao Avalara
 */
export async function getJSONDownloadUrl(modelo: '55' | '57', xmlFileName: string): Promise<string> {
  try {
    await ensureSignedIn();
    
    // Procura pelo arquivo JSON mais recente com esse nome base
    // Formato esperado: nfe-55/json-enviados/arquivo_2026-01-28_1234567890.json
    const listFilesCallable = httpsCallable(functions, 'listStorageFiles');
    const result = await listFilesCallable({
      prefix: `${modelo}/json-enviados/${xmlFileName}`
    });
    
    if (!result.data || !Array.isArray(result.data)) {
      throw new Error('Arquivo JSON não encontrado');
    }

    // Retornar o path do arquivo (será usado para gerar URL de download)
    return (result.data as string[])[0];
  } catch (error) {
    console.error('Erro ao buscar URL do JSON:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Erro ao buscar arquivo JSON'
    );
  }
}

export async function reprocessLog(tenantId: string, logId: string): Promise<void> {
  await ensureSignedIn();
  const callable = httpsCallable<{ tenantId: string; logId: string }, unknown>(functions, 'reprocessXML');
  await callable({ tenantId, logId });
}
