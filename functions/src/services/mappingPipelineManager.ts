/**
 * MappingPipelineManager — Decisão de Design (Story 5.3 / RF-06.2/6.3)
 *
 * DECISÃO ARQUITETURAL:
 * Os plugins de mapeamento são registrados code-side via `mappingPluginRegistry.ts`
 * (pattern já existente). Cada plugin é uma classe/função pura identificada por um slug.
 *
 * A configuração de QUAIS plugins estão ativos e em qual ORDEM eles são executados
 * por modelo é armazenada no Firestore:
 *   Path: /tenants/{tenantId}/pipelineConfig/{model}
 *   Schema: { activePlugins: string[], order: string[] }
 *
 * Fluxo de runtime:
 * 1. `processXMLDirect` ou pipeline lê pipelineConfig do tenant
 * 2. Filtra plugins registrados pelos slugs ativos na config
 * 3. Executa plugins na ordem definida
 *
 * IMPLEMENTAÇÃO: a leitura de pipelineConfig e a execução ordenada ficam
 * para um épico futuro. Esta story apenas documenta a decisão.
 *
 * MANUTENÇÃO: para adicionar um plugin, registrá-lo em mappingPluginRegistry.ts.
 * Para ativá-lo por tenant/modelo, persistir o slug em pipelineConfig via callable.
 */
