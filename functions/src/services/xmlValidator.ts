/**
 * XMLValidator - Validação robusta de XML antes da conversão
 * Verifica: tamanho, schema, campos obrigatórios, formato
 * Created: 2026-02-12
 */

import xml2js from 'xml2js';

export interface XMLValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  documentType?: '55' | '57';
  size: number;
  details?: {
    chave?: string;
    cnpj?: string;
    numero?: string;
    serie?: string;
    dataEmissao?: string;
  };
}

export class XMLValidator {
  private static readonly MAX_FILE_SIZE_MB = 10; // 10 MB máximo
  private static readonly MAX_FILE_SIZE_BYTES = this.MAX_FILE_SIZE_MB * 1024 * 1024;
  
  // Campos obrigatórios por modelo - APENAS verificitar presença de blocos principais
  // O mapeamento real XML → JSON está em Mapping/Json de mapeamento de campo.json
  private static readonly REQUIRED_FIELDS_55 = [
    'NFe.infNFe.emit', // Bloco emitente deve existir
    'NFe.infNFe.det', // Itens devem existir
    'NFe.infNFe.total.ICMSTot' // Totalizadores devem existir
  ];

  private static readonly REQUIRED_FIELDS_57 = [
    'CTe.infCte.emit', // Bloco emitente deve existir
    'CTe.infCte.ide' // Dados de identificação devem existir
  ];

  private static readonly NFE_55_ROOT = 'NFe';
  private static readonly CTE_57_ROOT = 'CTe';

  /**
   * Valida XML fornecido
   * @param xmlContent Conteúdo XML em string
   * @param modelo Tipo esperado (55 ou 57), undefined para detectar
   * @returns Resultado da validação
   */
  static async validate(
    xmlContent: string,
    modelo?: '55' | '57'
  ): Promise<XMLValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Validar tamanho
    const sizeValidation = this.validateSize(xmlContent);
    if (!sizeValidation.valid) {
      errors.push(...sizeValidation.errors);
    }

    // 2. Validar formato XML bem-formado
    let parsedXml: any;
    try {
      const parser = new xml2js.Parser({
        ignoreAttrs: false,
        mergeAttrs: false,
        explicitArray: false,
        normalize: true, // Remove espaços extras
        tagNameProcessors: [xml2js.processors.stripPrefix], // Remove namespace prefixes
        attrNameProcessors: [xml2js.processors.stripPrefix]
      });
      parsedXml = await parser.parseStringPromise(xmlContent);
    } catch (error: any) {
      errors.push(`❌ XML malformado: ${error.message}`);
      return {
        valid: false,
        errors,
        warnings,
        size: xmlContent.length
      };
    }

    // 3. Detectar modelo
    const detectedModelo = this.detectModel(parsedXml);
    if (!detectedModelo) {
      console.error('[XMLValidator] Estrutura do XML parseado:', JSON.stringify(Object.keys(parsedXml), null, 2));
      errors.push('❌ Modelo não identificado (esperado NFe raiz ou CTe raiz)');
      return {
        valid: false,
        errors,
        warnings,
        size: xmlContent.length
      };
    }

    console.log(`[XMLValidator] Modelo detectado: ${detectedModelo}`);
    console.log(`[XMLValidator] Chaves raiz do XML: ${Object.keys(parsedXml).join(', ')}`);

    // Se modelo foi fornecido, validar compatibilidade
    if (modelo && modelo !== detectedModelo) {
      errors.push(
        `❌ Modelo incompatível: esperado ${modelo}, mas documento é modelo ${detectedModelo}`
      );
      return {
        valid: false,
        errors,
        warnings,
        size: xmlContent.length,
        documentType: detectedModelo
      };
    }

    const finalModelo = modelo || detectedModelo;

    // 4. Validar campos obrigatórios
    const fieldsValidation = this.validateRequiredFields(parsedXml, finalModelo);
    if (!fieldsValidation.valid) {
      errors.push(...fieldsValidation.errors);
    }

    // 5. Validar estrutura por modelo
    const structureValidation = this.validateStructure(parsedXml, finalModelo);
    if (!structureValidation.valid) {
      errors.push(...structureValidation.errors);
    }
    warnings.push(...structureValidation.warnings);

    // 6. Extrair detalhes para logging
    const details = this.extractDetails(parsedXml, finalModelo);

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      documentType: finalModelo,
      size: xmlContent.length,
      details
    };
  }

  /**
   * Valida tamanho do arquivo
   */
  private static validateSize(xmlContent: string): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    const sizeBytes = Buffer.byteLength(xmlContent, 'utf8');

    if (sizeBytes === 0) {
      errors.push('❌ XML vazio');
    } else if (sizeBytes > this.MAX_FILE_SIZE_BYTES) {
      errors.push(
        `❌ Arquivo muito grande: ${(sizeBytes / 1024 / 1024).toFixed(2)}MB (máximo ${this.MAX_FILE_SIZE_MB}MB)`
      );
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Detecta modelo (55 ou 57) baseado na raiz do XML
   * Suporta: NFe, nfeProc, CTe, cteProc
   */
  private static detectModel(parsedXml: any): '55' | '57' | null {
    // Formato direto: <NFe> ou <CTe>
    if (parsedXml.NFe) {
      return '55';
    } else if (parsedXml.CTe) {
      return '57';
    }
    
    // Formato processado pela SEFAZ: <nfeProc> ou <cteProc>
    if (parsedXml.nfeProc?.NFe) {
      return '55';
    } else if (parsedXml.cteProc?.CTe) {
      return '57';
    }
    
    return null;
  }

  /**
   * Extrai o documento interno (NFe ou CTe) do XML
   * Suporta tanto formato direto quanto processado (nfeProc/cteProc)
   */
  private static extractDocument(parsedXml: any, modelo: '55' | '57'): any {
    if (modelo === '55') {
      // Tentar formato direto primeiro
      if (parsedXml.NFe) {
        console.log('[XMLValidator] Formato direto NFe detectado');
        return parsedXml.NFe;
      }
      // Formato processado
      if (parsedXml.nfeProc?.NFe) {
        console.log('[XMLValidator] Formato nfeProc detectado');
        return parsedXml.nfeProc.NFe;
      }
      console.error('[XMLValidator] NFe não encontrado. Chaves disponíveis:', Object.keys(parsedXml));
    } else {
      // Tentar formato direto primeiro
      if (parsedXml.CTe) {
        console.log('[XMLValidator] Formato direto CTe detectado');
        return parsedXml.CTe;
      }
      // Formato processado
      if (parsedXml.cteProc?.CTe) {
        console.log('[XMLValidator] Formato cteProc detectado');
        return parsedXml.cteProc.CTe;
      }
      console.error('[XMLValidator] CTe não encontrado. Chaves disponíveis:', Object.keys(parsedXml));
    }
    return null;
  }

  /**
   * Valida campos obrigatórios - apenas blocos principais
   * Não validamos campos específicos pois o mapeamento XML → JSON cuida disso
   */
  private static validateRequiredFields(
    parsedXml: any,
    modelo: '55' | '57'
  ): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    const requiredBlocks = modelo === '55' ? this.REQUIRED_FIELDS_55 : this.REQUIRED_FIELDS_57;

    // Extrair documento interno (NFe ou CTe)
    const doc = this.extractDocument(parsedXml, modelo);
    if (!doc) {
      errors.push(`❌ Documento ${modelo === '55' ? 'NFe' : 'CTe'} não encontrado no XML`);
      return { valid: false, errors };
    }

    console.log(`[XMLValidator] Documento extraído. Chaves principais:`, Object.keys(doc).join(', '));

    // Criar objeto temporário com documento na raiz para getNestedValue funcionar
    const tempXml = modelo === '55' ? { NFe: doc } : { CTe: doc };

    // Validar apenas que os blocos principais existem
    for (const blockPath of requiredBlocks) {
      const block = this.getNestedValue(tempXml, blockPath);
      console.log(`[XMLValidator] Bloco ${blockPath}: ${block ? '✓ presente' : '✗ ausente'}`);
      if (!block) {
        errors.push(`❌ Bloco obrigatório ausente: ${blockPath}`);
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Valida estrutura básica por modelo
   * Não validamos campos específicos - deixamos para xmlToJsonConverter usar o mapeamento
   */
  private static validateStructure(
    parsedXml: any,
    modelo: '55' | '57'
  ): {
    valid: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];
    
    // Extrair documento interno
    const root = this.extractDocument(parsedXml, modelo);

    if (!root) {
      errors.push(`❌ Elemento raiz ${modelo === '55' ? 'NFe' : 'CTe'} não encontrado`);
      return { valid: false, errors, warnings };
    }

    // Criar objeto temporário para validações
    const tempXml = modelo === '55' ? { NFe: root } : { CTe: root };

    if (modelo === '55') {
      // Validações básicas para NF-e 55
      // Apenas verificar que principais blocos existem
      const hasEmit = root.infNFe?.emit;
      const hasDest = root.infNFe?.dest;
      const hasItens = root.infNFe?.det;
      const hasTotal = root.infNFe?.total;
      
      if (!hasEmit) {
        errors.push('❌ Bloco de emitente (emit) não encontrado na NFe');
      }
      if (!hasDest) {
        warnings.push('⚠️  Bloco de destinatário (dest) não encontrado na NFe');
      }
      if (!hasItens) {
        errors.push('❌ Bloco de itens (det) não encontrado na NFe');
      }
      if (!hasTotal) {
        errors.push('❌ Bloco de totais (total) não encontrado na NFe');
      }

      // Avisar sobre versão se presente
      const versao = root.infNFe?.$?.versao;
      if (versao && !['2.00', '4.00'].includes(versao)) {
        warnings.push(`⚠️  Versão da NFe não testada: ${versao}`);
      }
    } else if (modelo === '57') {
      // Validações básicas para CT-e 57
      const hasEmit = root.infCte?.emit;
      const hasIde = root.infCte?.ide;
      
      if (!hasEmit) {
        errors.push('❌ Bloco de emitente (emit) não encontrado no CTe');
      }
      if (!hasIde) {
        errors.push('❌ Bloco de identificação (ide) não encontrado no CTe');
      }

      // Avisar sobre versão
      const versao = root.infCte?.$?.versao;
      if (versao && !['2.00', '4.00'].includes(versao)) {
        warnings.push(`⚠️  Versão do CTe não testada: ${versao}`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Extrai dados importantes para logging
   */
  private static extractDetails(
    parsedXml: any,
    modelo: '55' | '57'
  ): {
    chave?: string;
    cnpj?: string;
    numero?: string;
    serie?: string;
    dataEmissao?: string;
  } {
    const details: any = {};

    // Extrair documento e criar tempXml para getNestedValue
    const doc = this.extractDocument(parsedXml, modelo);
    if (!doc) {
      return details;
    }
    
    const tempXml = modelo === '55' ? { NFe: doc } : { CTe: doc };

    if (modelo === '55') {
      // NFe 4.0: chave está no atributo Id do infNFe (formato: NFe + 44 dígitos)
      const infNFeId = doc.infNFe?.$?.Id || doc.infNFe?.$?.id;
      if (infNFeId && typeof infNFeId === 'string') {
        // Remover prefixo "NFe" se existir
        details.chave = infNFeId.replace(/^NFe/, '');
      }
      
      // Fallback: tentar protocolo (nfeProc)
      if (!details.chave && parsedXml.nfeProc?.protNFe?.infProt?.chNFe) {
        details.chave = parsedXml.nfeProc.protNFe.infProt.chNFe;
      }

      details.cnpj = this.getNestedValue(tempXml, 'NFe.infNFe.emit.CNPJ') ||
                     this.getNestedValue(tempXml, 'NFe.infNFe.emit.CPF');
      details.numero = this.getNestedValue(tempXml, 'NFe.infNFe.ide.nNF');
      details.serie = this.getNestedValue(tempXml, 'NFe.infNFe.ide.serie');
      
      // NFe 4.0 usa dhEmi (data+hora), NFe 2.0 usa dEmi (data)
      details.dataEmissao = this.getNestedValue(tempXml, 'NFe.infNFe.ide.dhEmi') ||
                           this.getNestedValue(tempXml, 'NFe.infNFe.ide.dEmi');
    } else {
      // CTe: chave está no atributo Id do infCte (formato: CTe + 44 dígitos)
      const infCteId = doc.infCte?.$?.Id || doc.infCte?.$?.id;
      if (infCteId && typeof infCteId === 'string') {
        details.chave = infCteId.replace(/^CTe/, '');
      }
      
      // Fallback: tentar protocolo (cteProc)
      if (!details.chave && parsedXml.cteProc?.protCTe?.infProt?.chCTe) {
        details.chave = parsedXml.cteProc.protCTe.infProt.chCTe;
      }

      details.cnpj = this.getNestedValue(tempXml, 'CTe.infCte.emit.CNPJ') ||
                     this.getNestedValue(tempXml, 'CTe.infCte.emit.CPF');
      details.numero = this.getNestedValue(tempXml, 'CTe.infCte.ide.nCT');
      details.serie = this.getNestedValue(tempXml, 'CTe.infCte.ide.serie');
      
      // CTe 4.0 usa dhEmi, CTe 2.0 usa dEmi
      details.dataEmissao = this.getNestedValue(tempXml, 'CTe.infCte.ide.dhEmi') ||
                           this.getNestedValue(tempXml, 'CTe.infCte.ide.dEmi');
    }

    return details;
  }

  /**
   * Obtém valor aninhado de objeto usando caminho "a.b.c"
   */
  private static getNestedValue(obj: any, path: string): any {
    try {
      return path.split('.').reduce((current, prop) => current?.[prop], obj);
    } catch {
      return undefined;
    }
  }

  /**
   * Valida apenas formato/tamanho (sem parse completo)
   * Mais rápido para rejeitar XMLs óbviamente inválidos
   */
  static validateQuick(xmlContent: string, maxSizeMB: number = 10): {
    valid: boolean;
    error?: string;
  } {
    // Verificar tamanho
    const sizeBytes = Buffer.byteLength(xmlContent, 'utf8');
    if (sizeBytes === 0) {
      return { valid: false, error: 'XML vazio' };
    }

    if (sizeBytes > maxSizeMB * 1024 * 1024) {
      return {
        valid: false,
        error: `Arquivo muito grande: ${(sizeBytes / 1024 / 1024).toFixed(2)}MB (máximo ${maxSizeMB}MB)`
      };
    }

    // Verificar formato básico
    const trimmed = xmlContent.trim();
    if (!trimmed.startsWith('<')) {
      return { valid: false, error: 'Arquivo não parece ser XML válido' };
    }

    // Verificar se tem closing tag
    if (!trimmed.includes('</')) {
      return { valid: false, error: 'XML incompleto (faltam closing tags)' };
    }

    return { valid: true };
  }

  /**
   * Retorna configurações padrão
   */
  static getConfig() {
    return {
      maxFileSizeMB: this.MAX_FILE_SIZE_MB,
      maxFileSizeBytes: this.MAX_FILE_SIZE_BYTES,
      requiredFields55: this.REQUIRED_FIELDS_55,
      requiredFields57: this.REQUIRED_FIELDS_57
    };
  }
}

export default XMLValidator;
