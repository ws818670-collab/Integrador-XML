/**
 * MappingPluginRegistry - Registro central de plugins de mapeamento
 * 
 * Gerencia registro, descoberta e resolução de dependências de plugins
 */

import { MappingPlugin, MappingContext, MappingResult } from './mappingPlugin';

export class MappingPluginRegistry {
  private plugins: Map<string, MappingPlugin> = new Map();
  private pluginsByPriority: MappingPlugin[] = [];

  /**
   * Registrar um plugin
   */
  register(plugin: MappingPlugin): void {
    // Validar nome único
    if (this.plugins.has(plugin.name)) {
      throw new Error(`Plugin com nome "${plugin.name}" já está registrado`);
    }

    // Validar dependências
    if (plugin.dependencies) {
      for (const dep of plugin.dependencies) {
        if (!this.plugins.has(dep)) {
          console.warn(`Plugin "${plugin.name}" depende de "${dep}" que não está registrado`);
        }
      }
    }

    this.plugins.set(plugin.name, plugin);
    this.rebuildPriorityList();

    console.log(`✅ Plugin registrado: ${plugin.name} (v${plugin.version}, prioridade: ${plugin.priority})`);
  }

  /**
   * Desregistrar um plugin
   */
  unregister(name: string): boolean {
    const removed = this.plugins.delete(name);
    if (removed) {
      this.rebuildPriorityList();
      console.log(`✅ Plugin removido: ${name}`);
    }
    return removed;
  }

  /**
   * Obter plugin pelo nome
   */
  get(name: string): MappingPlugin | undefined {
    return this.plugins.get(name);
  }

  /**
   * Obter todos os plugins
   */
  getAll(): MappingPlugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Encontrar plugins que podem handles o contexto
   */
  findApplicable(context: MappingContext): MappingPlugin[] {
    return this.pluginsByPriority.filter(plugin => plugin.canHandle(context));
  }

  /**
   * Encontrar plugin com maior prioridade que pode handles o contexto
   */
  findBestMatch(context: MappingContext): MappingPlugin | undefined {
    const applicable = this.findApplicable(context);
    return applicable.length > 0 ? applicable[0] : undefined;
  }

  /**
   * Obter informações sobre plugin
   */
  getInfo(name: string): { name: string; version: string; description: string; priority: number } | undefined {
    const plugin = this.get(name);
    if (!plugin) return undefined;

    return {
      name: plugin.name,
      version: plugin.version,
      description: plugin.description,
      priority: plugin.priority
    };
  }

  /**
   * Listar todos os plugins registrados
   */
  listPlugins(): Array<{
    name: string;
    version: string;
    description: string;
    priority: number;
    dependencies?: string[];
  }> {
    return Array.from(this.plugins.values()).map(p => ({
      name: p.name,
      version: p.version,
      description: p.description,
      priority: p.priority,
      dependencies: p.dependencies
    }));
  }

  /**
   * Validar integridade do registry
   */
  validate(): {
    valid: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Verificar dependências
    for (const plugin of this.plugins.values()) {
      if (plugin.dependencies) {
        for (const dep of plugin.dependencies) {
          if (!this.plugins.has(dep)) {
            errors.push(`Plugin "${plugin.name}" depende de "${dep}" que não está registrado`);
          }
        }
      }
    }

    // Verificar duplicação de prioridade
    const priorities = new Map<number, string[]>();
    for (const plugin of this.plugins.values()) {
      if (!priorities.has(plugin.priority)) {
        priorities.set(plugin.priority, []);
      }
      priorities.get(plugin.priority)!.push(plugin.name);
    }

    for (const [priority, pluginNames] of priorities.entries()) {
      if (pluginNames.length > 1) {
        warnings.push(`${pluginNames.length} plugins com mesma prioridade ${priority}: ${pluginNames.join(', ')}`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Limpar todos os plugins
   */
  clear(): void {
    this.plugins.clear();
    this.pluginsByPriority = [];
  }

  /**
   * Reconstruir lista ordenada por prioridade
   */
  private rebuildPriorityList(): void {
    this.pluginsByPriority = Array.from(this.plugins.values()).sort((a, b) => b.priority - a.priority);
  }
}

// Instância global do registry
export const globalPluginRegistry = new MappingPluginRegistry();
