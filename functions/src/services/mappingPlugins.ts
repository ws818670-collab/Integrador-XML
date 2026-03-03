/**
 * Plugins de Exemplo - Implementações concretas do sistema de mapeamento
 * 
 * Demonstra como criar plugins para diferentes clientes e casos de uso
 */

import { BaseMappingPlugin, MappingContext, MappingResult } from './mappingPlugin';

/**
 * Plugin Base: Normalização de Dados
 * Sempre executado, limpa e padroniza os dados
 */
export class NormalizationPlugin extends BaseMappingPlugin {
  name = 'normalization';
  version = '1.0.0';
  description = 'Normalização padrão de dados XML';
  priority = 10;

  canHandle(): boolean {
    // Este plugin sempre é aplicável
    return true;
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    try {
      const normalized = {
        ...context.xmlData,
        processedAt: new Date().toISOString(),
        tenantId: context.tenantId,
        modelo: context.modelo,
        environment: context.environment
      };

      return {
        success: true,
        data: normalized,
        appliedRules: ['Normalização padrão aplicada']
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

/**
 * Plugin: Mapeamento Específico para Cliente
 * Aplicavel apenas para clientes específicos
 */
export class ClientSpecificPlugin extends BaseMappingPlugin {
  name = 'client-acme';
  version = '1.0.0';
  description = 'Mapeamento customizado para cliente ACME Corp';
  priority = 50;
  dependencies = ['normalization'];

  private targetClients = ['acme-corp', 'acme-subsidiary'];

  canHandle(context: MappingContext): boolean {
    return this.targetClients.includes(context.clientId);
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    try {
      const acmeData = {
        ...context.xmlData,
        // Transformações específicas da ACME
        acmeProjectCode: context.xmlData.nfeId,
        acmeDepartment: 'Finance',
        costCenter: '12345',
        // Mapeamento de campos
        vendorName: context.xmlData.emitente?.xNome || 'Unknown',
        invoiceAmount: context.xmlData.total?.vNF || 0,
        // Adicionar metadados específicos
        _appliedMappings: ['ACME-Field-Mapping-v1']
      };

      return {
        success: true,
        data: acmeData,
        appliedRules: [
          'Mapeamento ACME aplicado',
          'Campos customizados adicionados'
        ]
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

/**
 * Plugin: Validação de Conformidade
 * Valida dados conforme regulações
 */
export class ComplianceValidationPlugin extends BaseMappingPlugin {
  name = 'compliance-validation';
  version = '1.0.0';
  description = 'Validação de conformidade fiscal';
  priority = 30;

  canHandle(): boolean {
    return true;
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    const warnings: string[] = [];

    try {
      // Validações
      if (context.environment === 'production') {
        if (!context.xmlData.nfeId) {
          warnings.push('NF-e ID ausente em produção');
        }
        if (!context.xmlData.serie) {
          warnings.push('Série ausente em produção');
        }
      }

      return {
        success: true,
        data: context.xmlData,
        warnings: warnings.length > 0 ? warnings : undefined,
        appliedRules: ['Validação de conformidade executada']
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

/**
 * Plugin: Modelo 55 (NF-e)
 * Específico para documentos modelo 55
 */
export class NFe55MappingPlugin extends BaseMappingPlugin {
  name = 'modelo-55-nfe';
  version = '1.0.0';
  description = 'Mapeamento específico para NF-e modelo 55';
  priority = 40;

  canHandle(context: MappingContext): boolean {
    return context.modelo === '55';
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    try {
      const nfeData = {
        ...context.xmlData,
        documentType: 'NF-e',
        modeloNFe: '55',
        // Criar apontadores para campos específicos de NFe
        emitente: context.xmlData.infNFe?.ide?.emit,
        destinatario: context.xmlData.infNFe?.ide?.dest,
        produtos: context.xmlData.infNFe?.det || [],
        totalNFe: context.xmlData.infNFe?.total,
        // Adicionar validações modelo 55
        _modelo55Validation: this.validateNFe55(context.xmlData)
      };

      return {
        success: true,
        data: nfeData,
        appliedRules: ['Mapeamento NF-e modelo 55 aplicado']
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  private validateNFe55(data: any): Record<string, any> {
    return {
      hasEmitter: !!data.infNFe?.ide?.emit,
      hasProducts: Array.isArray(data.infNFe?.det) && data.infNFe.det.length > 0,
      hasTotal: !!data.infNFe?.total?.vNF
    };
  }
}

/**
 * Plugin: Modelo 57 (CTe)
 * Específico para documentos modelo 57
 */
export class CTe57MappingPlugin extends BaseMappingPlugin {
  name = 'modelo-57-cte';
  version = '1.0.0';
  description = 'Mapeamento específico para CTe modelo 57';
  priority = 40;

  canHandle(context: MappingContext): boolean {
    return context.modelo === '57';
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    try {
      const cteData = {
        ...context.xmlData,
        documentType: 'CTe',
        modeloCTe: '57',
        // Criar apontadores para campos específicos de CTe
        prestador: context.xmlData.infCte?.ide?.emit,
        tomador: context.xmlData.infCte?.ide?.dest,
        carga: context.xmlData.infCte?.infCteNorm?.infDoc,
        frete: context.xmlData.infCte?.infCteNorm?.infNav,
        // Adicionar validações modelo 57
        _modelo57Validation: this.validateCTe57(context.xmlData)
      };

      return {
        success: true,
        data: cteData,
        appliedRules: ['Mapeamento CTe modelo 57 aplicado']
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  private validateCTe57(data: any): Record<string, any> {
    return {
      hasPrestador: !!data.infCte?.ide?.emit,
      hasTomador: !!data.infCte?.ide?.dest,
      hasFreight: !!data.infCte?.infCteNorm?.infNav
    };
  }
}

/**
 * Plugin: Enriquecimento com Dados Externos
 * Busca dados adicionais (futuro)
 */
export class ExternalDataEnrichmentPlugin extends BaseMappingPlugin {
  name = 'external-enrichment';
  version = '1.0.0';
  description = 'Enriquece dados com informações externas';
  priority = 20;

  canHandle(): boolean {
    return true;
  }

  async execute(context: MappingContext): Promise<MappingResult> {
    try {
      // Aqui seria integrado com APIs externas
      // Por exemplo: buscar dados de fornecedor, taxas cambiais, etc

      return {
        success: true,
        data: {
          ...context.xmlData,
          enrichedAt: new Date().toISOString()
        },
        appliedRules: ['Enriquecimento de dados executado']
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}
