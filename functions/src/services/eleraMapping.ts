/**
 * Serviço de Mapeamento Específico para Cliente ELERA
 * 
 * Este serviço lê a planilha "DADOS CTE - ELERA.xlsx" e aplica mapeamentos
 * personalizados de dataEntradaSaida e CFOP baseados no número da nota fiscal.
 */

import * as XLSX from 'xlsx';
import * as path from 'path';
import * as fs from 'fs';

interface EleraNFMapping {
  numeroNF: string;
  dataEntrada: string; // Data no formato da planilha (será convertido)
  cfop: string;
}

interface EleraCNPJMapping {
  cnpj: string;
  codigoEmpresa: string;
  codigoEstabelecimento: string;
}

let cachedNFMappings: Map<string, EleraNFMapping> | null = null;
let cachedCNPJMappings: Map<string, EleraCNPJMapping> | null = null;
let lastLoadTime = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutos

/**
 * Carrega a planilha do Elera e retorna Maps de mapeamentos
 */
function loadEleraMappings(): { nfMap: Map<string, EleraNFMapping>; cnpjMap: Map<string, EleraCNPJMapping> } {
  try {
    // Caminhos para as duas planilhas separadas
    const nfXlsxPath = path.join(__dirname, '../..', 'DADOS CTE - ELERA.xlsx');
    const cadastroXlsxPath = path.join(__dirname, '../..', 'CADASTROS.xlsx');
    
    if (!fs.existsSync(nfXlsxPath)) {
      console.warn('⚠️ Planilha NF não encontrada em:', nfXlsxPath);
      return { nfMap: new Map(), cnpjMap: new Map() };
    }
    if (!fs.existsSync(cadastroXlsxPath)) {
      console.warn('⚠️ Planilha CADASTROS não encontrada em:', cadastroXlsxPath);
      return { nfMap: new Map(), cnpjMap: new Map() };
    }

    console.log('📊 Carregando planilhas ELERA:');
    console.log('   - NF: ' + nfXlsxPath);
    console.log('   - Cadastros: ' + cadastroXlsxPath);
    
    const nfMappings = new Map<string, EleraNFMapping>();
    const cnpjMappings = new Map<string, EleraCNPJMapping>();

    // ========== LEITURA DA PLANILHA 1: Dados de NF ==========
    const nfWorkbook = XLSX.readFile(nfXlsxPath);
    const nfSheetName = nfWorkbook.SheetNames[0];
    if (nfSheetName) {
      console.log(`📖 Lendo dados de NF da aba: "${nfSheetName}"`);
      const nfSheet = nfWorkbook.Sheets[nfSheetName];
      const nfData = XLSX.utils.sheet_to_json(nfSheet, { header: 1 }) as any[][];
      const nfHeader = nfData[0] as string[];
      
      const numeroNFIndex = nfHeader.findIndex(col => 
        col && (col.toLowerCase().includes('numero') && col.toLowerCase().includes('nf'))
      );
      const dataEntradaIndex = nfHeader.findIndex(col => 
        col && (col.toLowerCase().includes('data') && col.toLowerCase().includes('entrada'))
      );
      const cfopIndex = nfHeader.findIndex(col => 
        col && col.toLowerCase().includes('cfop')
      );

      console.log(`✅ Colunas NF encontradas: NumeroNF[${numeroNFIndex}], DataEntrada[${dataEntradaIndex}], CFOP[${cfopIndex}]`);

      // Processar linhas de NF
      for (let i = 1; i < nfData.length; i++) {
        const row = nfData[i];
        const numeroNF = String(row[numeroNFIndex] || '').trim();
        const dataEntrada = row[dataEntradaIndex];
        const cfop = row[cfopIndex];

        if (numeroNF && dataEntrada && cfop) {
          let dataFormatada = '';
          if (typeof dataEntrada === 'number') {
            const excelDate = XLSX.SSF.parse_date_code(dataEntrada);
            dataFormatada = `${excelDate.y}-${String(excelDate.m).padStart(2, '0')}-${String(excelDate.d).padStart(2, '0')}T00:00:00-03:00`;
          } else if (typeof dataEntrada === 'string') {
            dataFormatada = convertDateFormat(dataEntrada);
          }

          nfMappings.set(numeroNF, {
            numeroNF,
            dataEntrada: dataFormatada,
            cfop
          });
        }
      }
      console.log(`✅ ${nfMappings.size} mapeamentos de NF carregados`);
    }

    // ========== LEITURA DA PLANILHA 2: Dados de CNPJ ==========
    const cadastroWorkbook = XLSX.readFile(cadastroXlsxPath);
    const cadastroSheetName = cadastroWorkbook.SheetNames[0];
    if (cadastroSheetName) {
      console.log(`📖 Lendo dados de CNPJ da planilha CADASTROS, aba: "${cadastroSheetName}"`);
      const cadastroSheet = cadastroWorkbook.Sheets[cadastroSheetName];
      const cadastroData = XLSX.utils.sheet_to_json(cadastroSheet, { header: 1 }) as any[][];
      const cadastroHeader = cadastroData[0] as string[];
      
      const cnpjIndex = cadastroHeader.findIndex(col => 
        col && col.toLowerCase().includes('cnpj')
      );
      const codigoEmpresaIndex = cadastroHeader.findIndex(col => 
        col && col.toLowerCase().includes('codigo') && col.toLowerCase().includes('empresa')
      );
      const codigoEstabelecimentoIndex = cadastroHeader.findIndex(col => 
        col && (col.toLowerCase().includes('estabelecimento') || col.toLowerCase().includes('estab'))
      );

      console.log(`✅ Colunas CNPJ encontradas: CNPJ[${cnpjIndex}], CodigoEmpresa[${codigoEmpresaIndex}], CodigoEstabelecimento[${codigoEstabelecimentoIndex}]`);

      // Processar linhas de CNPJ
      for (let i = 1; i < cadastroData.length; i++) {
        const row = cadastroData[i];
        if (!row || row.length === 0) continue;
        
        const cnpj = String(row[cnpjIndex] || '').trim().replace(/\D/g, '');
        const codigoEmpresa = String(row[codigoEmpresaIndex] || '').trim();
        const codigoEstabelecimento = String(row[codigoEstabelecimentoIndex] || '').trim();

        if (i <= 5) {
          console.log(`📋 Linha ${i}: CNPJ="${cnpj}", empresa="${codigoEmpresa}", estab="${codigoEstabelecimento}"`);
        }

        if (cnpj && codigoEmpresa && codigoEstabelecimento) {
          cnpjMappings.set(cnpj, {
            cnpj,
            codigoEmpresa,
            codigoEstabelecimento
          });
        }
      }
      console.log(`✅ ${cnpjMappings.size} mapeamentos de CNPJ carregados`);
    }

    console.log(`✅ Total carregado: ${nfMappings.size} NF + ${cnpjMappings.size} CNPJ`);
    return { nfMap: nfMappings, cnpjMap: cnpjMappings };

  } catch (error) {
    console.error('❌ Erro ao carregar planilha ELERA:', error);
    return { nfMap: new Map(), cnpjMap: new Map() };
  }
}

/**
 * Converte data de vários formatos para ISO 8601
 */
function convertDateFormat(dateStr: string): string {
  try {
    // Tentar formatos comuns: DD/MM/YYYY, YYYY-MM-DD, etc
    const patterns = [
      /^(\d{2})\/(\d{2})\/(\d{4})$/, // DD/MM/YYYY
      /^(\d{4})-(\d{2})-(\d{2})$/,   // YYYY-MM-DD
      /^(\d{2})-(\d{2})-(\d{4})$/,   // DD-MM-YYYY
    ];

    for (const pattern of patterns) {
      const match = dateStr.match(pattern);
      if (match) {
        if (pattern === patterns[0] || pattern === patterns[2]) {
          // DD/MM/YYYY ou DD-MM-YYYY
          const [, day, month, year] = match;
          return `${year}-${month}-${day}T00:00:00-03:00`;
        } else {
          // YYYY-MM-DD
          return `${dateStr}T00:00:00-03:00`;
        }
      }
    }

    console.warn('⚠️ Formato de data não reconhecido:', dateStr);
    return dateStr;
  } catch (error) {
    console.error('❌ Erro ao converter data:', dateStr, error);
    return dateStr;
  }
}

/**
 * Obtém o mapeamento para um número de NF específico
 */
export function getEleraNFMapping(numeroNF: string): EleraNFMapping | null {
  // Cache com expiração
  const now = Date.now();
  if (!cachedNFMappings || !cachedCNPJMappings || (now - lastLoadTime) > CACHE_DURATION) {
    const { nfMap, cnpjMap } = loadEleraMappings();
    cachedNFMappings = nfMap;
    cachedCNPJMappings = cnpjMap;
    lastLoadTime = now;
  }

  const numeroClean = numeroNF.trim();
  const mapping = cachedNFMappings.get(numeroClean);
  
  if (mapping) {
    console.log(`✅ Mapeamento ELERA NF encontrado para NF ${numeroClean}:`, mapping);
  } else {
    console.log(`⚠️ Nenhum mapeamento ELERA para NF ${numeroClean}`);
  }

  return mapping || null;
}

/**
 * Obtém o mapeamento para um CNPJ específico
 */
export function getEleraCNPJMapping(cnpj: string): EleraCNPJMapping | null {
  // Cache com expiração
  const now = Date.now();
  const cacheExpired = !cachedNFMappings || !cachedCNPJMappings || (now - lastLoadTime) > CACHE_DURATION;
  if (cacheExpired) {
    console.log(`🔄 Cache expirado ou vazio, recarregando planilha ELERA...`);
    const { nfMap, cnpjMap } = loadEleraMappings();
    cachedNFMappings = nfMap;
    cachedCNPJMappings = cnpjMap;
    lastLoadTime = now;
    console.log(`✅ Planilha carregada: ${cnpjMap.size} CNPJs mapeados`);
  } else {
    console.log(`💾 Usando cache: ${cachedCNPJMappings!.size} CNPJs em cache (${((now - lastLoadTime) / 1000 / 60).toFixed(1)} min atrás)`);
  }

  const cnpjClean = cnpj.replace(/\D/g, ''); // Remove formatação
  console.log(`🔍 Buscando CNPJ "${cnpjClean}" no cache (${cachedCNPJMappings!.size} entradas)`);
  const mapping = cachedCNPJMappings!.get(cnpjClean);
  
  if (mapping) {
    console.log(`✅ Mapeamento ELERA CNPJ encontrado para ${cnpjClean}:`, mapping);
  } else {
    console.log(`⚠️ Nenhum mapeamento ELERA para CNPJ ${cnpjClean}`);
    console.log(`📋 CNPJs disponíveis no cache: ${Array.from(cachedCNPJMappings!.keys()).join(', ')}`);
  }

  return mapping || null;
}

/**
 * Verifica se um cliente é Elera (por nome ou ID)
 */
export function isEleraClient(clientName?: string, clientId?: string): boolean {
  if (!clientName && !clientId) {
    console.log('⚠️ isEleraClient: sem clientName nem clientId');
    return false;
  }
  
  const nameMatch = clientName?.toLowerCase().includes('elera');
  const idMatch = clientId?.toLowerCase().includes('elera');
  
  const result = Boolean(nameMatch || idMatch);
  console.log(`🔍 isEleraClient: clientName="${clientName}", clientId="${clientId}", nameMatch=${nameMatch}, idMatch=${idMatch}, result=${result}`);
  
  return result;
}

/**
 * Aplica mapeamento Elera a um documento já convertido
 */
export function applyEleraMapping(
  documento: any,
  clientName?: string,
  clientId?: string
): any {
  console.log(`🔍 applyEleraMapping INICIADO: clientName="${clientName}", clientId="${clientId}"`);
  
  if (!isEleraClient(clientName, clientId)) {
    console.log(`🔍 applyEleraMapping: NÃO é cliente Elera, retornando documento inalterado`);
    return documento; // Não é Elera, retorna sem modificações
  }

  console.log(`✅ applyEleraMapping: CONFIRMADO como cliente Elera`);

  // 1. Aplicar mapeamento de Código Empresa e Estabelecimento baseado no CNPJ
  // O codigoEmpresa/codigoContribuinte já está preenchido com o CNPJ correto
  // (remetente para entrada, emitente para saída)
  const operacao = documento.operacao;
  const cnpjParaMapeamento = documento.codigoEmpresa || '';
  
  console.log(`📋 ELERA: Operação ${operacao === 0 ? 'ENTRADA' : 'SAÍDA'} - CNPJ para mapeamento: ${cnpjParaMapeamento}`);

  if (cnpjParaMapeamento) {
    const cnpjMapping = getEleraCNPJMapping(cnpjParaMapeamento);
    if (cnpjMapping) {
      console.log(`🔄 ELERA: Substituindo codigoEmpresa de "${documento.codigoEmpresa}" para "${cnpjMapping.codigoEmpresa}"`);
      console.log(`🔄 ELERA: Substituindo codigoContribuinte de "${documento.codigoContribuinte}" para "${cnpjMapping.codigoEstabelecimento}"`);
      
      documento.codigoEmpresa = cnpjMapping.codigoEmpresa;
      documento.codigoContribuinte = cnpjMapping.codigoEstabelecimento;
    } else {
      console.warn(`⚠️ ELERA: Nenhum mapeamento CNPJ encontrado para ${cnpjParaMapeamento}, mantendo valores originais`);
    }
  }

  // 2. Aplicar mapeamento por Número NF (data e CFOP)
  const numeroNF = documento.numeroDocumento;
  if (!numeroNF) {
    console.warn('⚠️ Documento sem numeroDocumento, não é possível aplicar mapeamento ELERA de NF');
    return documento;
  }

  const nfMapping = getEleraNFMapping(numeroNF);
  if (!nfMapping) {
    console.log(`ℹ️ Sem mapeamento ELERA para NF ${numeroNF}, mantendo data e CFOP originais`);
    return documento;
  }

  // Aplicar dataEntradaSaida
  if (nfMapping.dataEntrada) {
    console.log(`🔄 ELERA: Substituindo dataEntradaSaida de "${documento.dataEntradaSaida}" para "${nfMapping.dataEntrada}"`);
    documento.dataEntradaSaida = nfMapping.dataEntrada;
    
    // Extrair periodoEscrituracao (AAAA-MM) da dataEntrada
    const periodoEscrituracao = nfMapping.dataEntrada.substring(0, 7); // Pega "YYYY-MM" de "YYYY-MM-DDTHH:mm:ss"
    console.log(`🔄 ELERA: Ajustando periodoEscrituracao de "${documento.periodoEscrituracao}" para "${periodoEscrituracao}"`);
    documento.periodoEscrituracao = periodoEscrituracao;
  }

  // Aplicar CFOP nos itens (cfop e cfopEmitente)
  if (nfMapping.cfop && documento.itens && Array.isArray(documento.itens)) {
    console.log(`🔄 ELERA: Aplicando CFOP ${nfMapping.cfop} em ${documento.itens.length} itens`);
    documento.itens = documento.itens.map((item: any) => ({
      ...item,
      cfop: nfMapping.cfop,
      cfopEmitente: Number(nfMapping.cfop) || nfMapping.cfop // Garante que cfopEmitente seja o mesmo valor
    }));
  }

  console.log(`✅ Mapeamento ELERA aplicado com sucesso para NF ${numeroNF}`);
  return documento;
}

/**
 * Força recarregar a planilha (útil para testes ou atualizações)
 */
export function reloadEleraMappings(): void {
  cachedNFMappings = null;
  cachedCNPJMappings = null;
  lastLoadTime = 0;
  console.log('🔄 Cache de mapeamentos ELERA limpo');
}
