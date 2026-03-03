/**
 * MappingPluginManager - Orquestra execução de plugins com dependências
 * 
 * Responsável por:
 * - Resolver dependências entre plugins
 * - Executar plugins em ordem correta
 * - Passar resultados entre plugins (pipeline)
 * - Tratamento de erros
 * - Logging e auditoria
 */

import {
  MappingPlugin,
  MappingContext,
  MappingResult,
  BaseMappingPlugin
} from './mappingPlugin';
import { MappingPluginRegistry, globalPluginRegistry } from './mappingPluginRegistry';

export interface ExecutionOptions {
  stopOnError?: boolean;
  parallelize?: boolean;
  maxRetries?: number;
  timeout?: number; // milliseconds
}

export interface ExecutionResult {
  success: boolean;
  final: MappingResult;
  executions: Array<{
    plugin: string;
    result: MappingResult;
    duration: number;
    error?: string;
  }>;
  totalDuration: number;
}

export class MappingPluginManager {
  private registry: MappingPluginRegistry;

  constructor(registry?: MappingPluginRegistry) {
    this.registry = registry || globalPluginRegistry;
  }

  /**
   * Executar mapeamento com plugins aplicáveis
   */
  async execute(
    context: MappingContext,
    options: ExecutionOptions = {}
  ): Promise<ExecutionResult> {
    const startTime = Date.now();
    const stopOnError = options.stopOnError ?? true;
    const results: ExecutionResult['executions'] = [];
    let finalResult: MappingResult = {
      success: true,
      data: context.xmlData,
      appliedRules: []
    };

    try {
      // Encontrar plugins aplicáveis
      const applicablePlugins = this.registry.findApplicable(context);

      if (applicablePlugins.length === 0) {
        console.warn(`⚠️ Nenhum plugin disponível para contexto: ${context.tenantId}/${context.clientId}`);
        return {
          success: true,
          final: finalResult,
          executions: [],
          totalDuration: Date.now() - startTime
        };
      }

      console.log(`🔄 Executando ${applicablePlugins.length} plugins para ${context.clientId}`);

      // Resolver dependências
      const orderedPlugins = this.resolveDependencies(applicablePlugins);

      // Executar plugins em sequência
      for (const plugin of orderedPlugins) {
        const pluginStart = Date.now();

        try {
          // Validar plugin
          const validation = plugin.validate(context);
          if (!validation.valid) {
            const errorMsg = `Plugin ${plugin.name} falhou na validação: ${validation.errors?.join(', ')}`;
            console.error(`❌ ${errorMsg}`);

            results.push({
              plugin: plugin.name,
              result: { success: false, error: errorMsg },
              duration: Date.now() - pluginStart,
              error: errorMsg
            });

            if (stopOnError) {
              finalResult.success = false;
              finalResult.error = errorMsg;
              break;
            }
            continue;
          }

          // Executar plugin
          const pluginContext = {
            ...context,
            xmlData: finalResult.data || context.xmlData
          };

          const pluginResult = await this.executeWithTimeout(
            plugin,
            pluginContext,
            options.timeout || 30000
          );

          const duration = Date.now() - pluginStart;

          results.push({
            plugin: plugin.name,
            result: pluginResult,
            duration
          });

          // Atualizar resultado final
          if (pluginResult.success) {
            finalResult.data = pluginResult.data || finalResult.data;
            finalResult.appliedRules?.push(
              ...((pluginResult.appliedRules || []) as string[])
            );

            if (pluginResult.warnings) {
              finalResult.warnings = [...(finalResult.warnings || []), ...pluginResult.warnings];
            }

            console.log(
              `✅ ${plugin.name} executado com sucesso (${duration}ms)`
            );
          } else {
            console.error(`❌ ${plugin.name} falhou: ${pluginResult.error}`);

            if (stopOnError) {
              finalResult.success = false;
              finalResult.error = pluginResult.error;
              break;
            }
          }
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          const duration = Date.now() - pluginStart;

          console.error(`❌ Erro ao executar ${plugin.name}: ${errorMsg}`);

          results.push({
            plugin: plugin.name,
            result: { success: false, error: errorMsg },
            duration,
            error: errorMsg
          });

          if (stopOnError) {
            finalResult.success = false;
            finalResult.error = errorMsg;
            break;
          }
        }
      }

      const totalDuration = Date.now() - startTime;
      console.log(`✅ Execução concluída em ${totalDuration}ms`);

      return {
        success: finalResult.success,
        final: finalResult,
        executions: results,
        totalDuration
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(`❌ Erro geral no manager: ${errorMsg}`);

      return {
        success: false,
        final: {
          success: false,
          error: errorMsg
        },
        executions: results,
        totalDuration: Date.now() - startTime
      };
    }
  }

  /**
   * Executar plugin com timeout
   */
  private async executeWithTimeout(
    plugin: MappingPlugin,
    context: MappingContext,
    timeoutMs: number
  ): Promise<MappingResult> {
    return Promise.race([
      plugin.execute(context),
      new Promise<MappingResult>((_resolve, reject) =>
        setTimeout(() => reject(new Error(`Plugin ${plugin.name} timeout`)), timeoutMs)
      )
    ]);
  }

  /**
   * Resolver dependências entre plugins (topological sort)
   */
  private resolveDependencies(plugins: MappingPlugin[]): MappingPlugin[] {
    const resolved: MappingPlugin[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (pluginName: string) => {
      if (visited.has(pluginName)) return;
      if (visiting.has(pluginName)) {
        throw new Error(`Dependência circular detectada: ${pluginName}`);
      }

      visiting.add(pluginName);

      const plugin = plugins.find(p => p.name === pluginName);
      if (!plugin) return;

      if (plugin.dependencies) {
        for (const dep of plugin.dependencies) {
          visit(dep);
        }
      }

      visiting.delete(pluginName);
      visited.add(pluginName);
      resolved.push(plugin);
    };

    for (const plugin of plugins) {
      visit(plugin.name);
    }

    return resolved;
  }

  /**
   * Registrar plugin
   */
  register(plugin: MappingPlugin): void {
    this.registry.register(plugin);
  }

  /**
   * Desregistrar plugin
   */
  unregister(name: string): boolean {
    return this.registry.unregister(name);
  }

  /**
   * Listar plugins registrados
   */
  listPlugins() {
    return this.registry.listPlugins();
  }

  /**
   * Validar registry
   */
  validate() {
    return this.registry.validate();
  }
}

// Instância padrão
export const defaultPluginManager = new MappingPluginManager(globalPluginRegistry);
