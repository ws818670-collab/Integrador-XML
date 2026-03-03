/**
 * MappingPlugin - Interface base para plugins de mapeamento
 * 
 * Sistema de plugin para permitir mapeamentos customizados por cliente
 * sem condicionais espalhadas pelo código
 */

export interface MappingContext {
  tenantId: string;
  clientId: string;
  modelo: '55' | '57';
  environment: 'sandbox' | 'production';
  xmlData: any;
  metadata?: Record<string, any>;
}

export interface MappingResult {
  success: boolean;
  data?: Record<string, any>;
  error?: string;
  warnings?: string[];
  appliedRules?: string[];
}

export interface MappingPlugin {
  /**
   * Nome único do plugin
   */
  name: string;

  /**
   * Versão do plugin
   */
  version: string;

  /**
   * Descrição
   */
  description: string;

  /**
   * Determina se este plugin pode ser aplicado ao contexto
   */
  canHandle(context: MappingContext): boolean;

  /**
   * Executar mapeamento
   */
  execute(context: MappingContext): Promise<MappingResult>;

  /**
   * Prioridade de execução (0-100, maior = mais preferência)
   * Usada quando múltiplos plugins podem handles o resultado
   */
  priority: number;

  /**
   * Dependências de outros plugins que devem executar antes
   */
  dependencies?: string[];

  /**
   * Validar se plugin pode executar
   */
  validate(context: MappingContext): { valid: boolean; errors?: string[] };
}

/**
 * Base abstrata para implementações de plugins
 */
export abstract class BaseMappingPlugin implements MappingPlugin {
  abstract name: string;
  abstract version: string;
  abstract description: string;
  abstract priority: number;
  dependencies?: string[];

  abstract canHandle(context: MappingContext): boolean;

  abstract execute(context: MappingContext): Promise<MappingResult>;

  validate(context: MappingContext): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];

    if (!context.tenantId) {
      errors.push('tenantId é obrigatório');
    }
    if (!context.clientId) {
      errors.push('clientId é obrigatório');
    }
    if (!context.modelo || !['55', '57'].includes(context.modelo)) {
      errors.push('modelo deve ser 55 ou 57');
    }
    if (!context.environment || !['sandbox', 'production'].includes(context.environment)) {
      errors.push('environment deve ser sandbox ou production');
    }
    if (!context.xmlData) {
      errors.push('xmlData é obrigatório');
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined
    };
  }
}
