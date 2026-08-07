/**
 * Cloud Functions para Validação de Qualidade de Dados Externos
 * 
 * Expõe endpoints HTTP callable para validar planilhas/dados auxiliares
 * antes de serem aplicados nos mapeamentos.
 */

import * as functions from 'firebase-functions';
import { ExternalDataQualityValidator, ValidationRule } from '../services/externalDataQualityValidator';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess } from '../services/tenantAccess';
import * as path from 'path';

// Diretório-base seguro para dados externos (planilhas empacotadas com a função).
// Nenhum caminho fornecido pelo cliente é aceito fora daqui — apenas o nome do
// arquivo (basename) é usado, prevenindo path traversal e leitura arbitrária
// de arquivos do sistema de arquivos do container.
const EXTERNAL_DATA_BASE_DIR = path.join(__dirname, '../..');

/**
 * Resolve com segurança o caminho de um arquivo de dados externos.
 * - Para tipos conhecidos ('elera-cte'/'cadastros'), ignora qualquer path vindo
 *   do cliente e usa sempre o arquivo fixo empacotado com a função.
 * - Para 'custom', aceita apenas o nome do arquivo (sem diretórios) e resolve
 *   dentro de EXTERNAL_DATA_BASE_DIR — nunca um caminho absoluto ou com "..".
 */
function resolveSafeFilePath(dataType: 'elera-cte' | 'cadastros' | 'custom', filePath?: string): string {
  if (dataType === 'elera-cte') {
    return path.join(EXTERNAL_DATA_BASE_DIR, 'DADOS CTE - ELERA.xlsx');
  }
  if (dataType === 'cadastros') {
    return path.join(EXTERNAL_DATA_BASE_DIR, 'CADASTROS.xlsx');
  }

  if (!filePath || typeof filePath !== 'string') {
    throw new functions.https.HttpsError('invalid-argument', 'filePath é obrigatório para dataType "custom"');
  }

  const safeName = path.basename(filePath);
  if (!safeName || safeName === '.' || safeName === '..') {
    throw new functions.https.HttpsError('invalid-argument', 'filePath inválido');
  }

  const resolved = path.join(EXTERNAL_DATA_BASE_DIR, safeName);
  if (!resolved.startsWith(EXTERNAL_DATA_BASE_DIR + path.sep) && resolved !== EXTERNAL_DATA_BASE_DIR) {
    throw new functions.https.HttpsError('invalid-argument', 'filePath inválido');
  }

  return resolved;
}

/**
 * Valida um arquivo de dados externo (Excel) conforme regras especificadas
 * 
 * @param tenantId - ID do tenant
 * @param dataType - Tipo: 'elera-cte' | 'cadastros' | 'custom'
 * @param filePath - (Opcional) Caminho do arquivo. Se não informado, usa padrão
 * @param rules - (Opcional para tipos conhecidos) Regras de validação customizadas
 */
export const validateExternalData = functions
  .https
  .onCall(async (request) => {
    try {
      // Validar autenticação
      if (!request.auth) {
        throw new functions.https.HttpsError(
          'unauthenticated',
          'Usuário não autenticado'
        );
      }

      const { tenantId, dataType, filePath, rules } = request.data as {
        tenantId: string;
        dataType: 'elera-cte' | 'cadastros' | 'custom';
        filePath?: string;
        rules?: ValidationRule[];
      };

      // Validar entrada
      if (!tenantId || !dataType) {
        throw new functions.https.HttpsError(
          'invalid-argument',
          'tenantId e dataType são obrigatórios'
        );
      }

      if (!['elera-cte', 'cadastros', 'custom'].includes(dataType)) {
        throw new functions.https.HttpsError(
          'invalid-argument',
          `dataType inválido: ${dataType}`
        );
      }

      if (dataType === 'custom' && (!rules || rules.length === 0)) {
        throw new functions.https.HttpsError(
          'invalid-argument',
          'Para dataType "custom", rules é obrigatório'
        );
      }

      // Acesso ao tenant precisa ser verificado antes de qualquer operação de arquivo
      const { isAdmin } = await requireTenantAccess(tenantId, request.auth);
      if (dataType === 'custom' && !isAdmin) {
        throw new functions.https.HttpsError(
          'permission-denied',
          'Apenas administradores podem validar arquivos customizados'
        );
      }

      // Determinar caminho (resolvido com segurança, sem aceitar path arbitrário do cliente) e regras
      const actualFilePath = resolveSafeFilePath(dataType, filePath);
      let validationRules: ValidationRule[] = [];

      if (dataType === 'elera-cte') {
        validationRules = ExternalDataQualityValidator.getEleraDataCTERules();
      } else if (dataType === 'cadastros') {
        validationRules = ExternalDataQualityValidator.getCadastrosRules();
      } else {
        validationRules = rules || [];
      }

      // Validar arquivo
      const report = ExternalDataQualityValidator.validateExcelFile(
        actualFilePath,
        validationRules,
        {
          checkDuplicates: dataType === 'cadastros' ? ['cnpj'] : dataType === 'elera-cte' ? ['numero'] : undefined,
        }
      );

      // Log para auditoria
      await AuditLogger.log(
        'EXTERNAL_DATA_VALIDATION',
        request.auth.uid,
        {
          dataType,
          filePath: actualFilePath,
          totalRows: report.totalRows,
          validRows: report.validRows,
          successRate: report.successRate,
          totalIssues: report.summary.totalIssues,
        },
        request,
        tenantId
      );

      console.log(
        `✅ Validação de dados concluída: ${report.fileName} - Taxa sucesso: ${report.successRate}%`
      );

      return {
        success: true,
        data: {
          fileName: report.fileName,
          totalRows: report.totalRows,
          validRows: report.validRows,
          invalidRows: report.invalidRows,
          successRate: report.successRate,
          structureValid: report.structureValid,
          summary: report.summary,
          isQualityGood: report.successRate >= 95 && report.summary.errors === 0,
          issues: report.issues.slice(0, 50), // Primeiros 50 issues
          duplicateKeys: report.duplicateKeys,
          validationTime: report.validationTime,
        },
      };
    } catch (error) {
      console.error('❌ Erro ao validar dados externos:', error);

      if (error instanceof functions.https.HttpsError) {
        throw error;
      }

      throw new functions.https.HttpsError(
        'internal',
        `Erro ao validar dados: ${error instanceof Error ? error.message : 'Desconhecido'}`
      );
    }
  });

/**
 * Obter relatório detalhado de qualidade de dados
 */
export const getDataQualityReport = functions
  .https
  .onCall(async (request) => {
    try {
      if (!request.auth) {
        throw new functions.https.HttpsError(
          'unauthenticated',
          'Usuário não autenticado'
        );
      }

      const { tenantId, dataType, filePath } = request.data as {
        tenantId: string;
        dataType: 'elera-cte' | 'cadastros' | 'custom';
        filePath?: string;
      };

      if (!tenantId || !dataType) {
        throw new functions.https.HttpsError(
          'invalid-argument',
          'tenantId e dataType são obrigatórios'
        );
      }

      const { isAdmin } = await requireTenantAccess(tenantId, request.auth);
      if (dataType === 'custom' && !isAdmin) {
        throw new functions.https.HttpsError(
          'permission-denied',
          'Apenas administradores podem validar arquivos customizados'
        );
      }

      // Mesmo processo de validateExternalData, mas retorna relatório completo
      const actualFilePath = resolveSafeFilePath(dataType, filePath);
      let validationRules: ValidationRule[] = [];

      if (dataType === 'elera-cte') {
        validationRules = ExternalDataQualityValidator.getEleraDataCTERules();
      } else if (dataType === 'cadastros') {
        validationRules = ExternalDataQualityValidator.getCadastrosRules();
      }

      const report = ExternalDataQualityValidator.validateExcelFile(
        actualFilePath,
        validationRules,
        {
          checkDuplicates: dataType === 'cadastros' ? ['cnpj'] : dataType === 'elera-cte' ? ['numero'] : undefined,
        }
      );

      const summary = ExternalDataQualityValidator.generateQualitySummary(report);

      await AuditLogger.log(
        'DATA_QUALITY_REPORT_GENERATED',
        request.auth.uid,
        {
          dataType,
          successRate: report.successRate,
        },
        request,
        tenantId
      );

      return {
        success: true,
        data: {
          report,
          summary,
          recommendation:
            report.successRate >= 95 && report.summary.errors === 0
              ? '✅ Dados prontos para uso'
              : report.successRate >= 80
              ? '⚠️ Dados podem ser usados com cautela. Revisar avisos.'
              : '❌ Dados não estão prontos. Corrigir erros antes de usar.',
        },
      };
    } catch (error) {
      console.error('❌ Erro ao gerar relatório:', error);

      if (error instanceof functions.https.HttpsError) {
        throw error;
      }

      throw new functions.https.HttpsError(
        'internal',
        `Erro ao gerar relatório: ${error instanceof Error ? error.message : 'Desconhecido'}`
      );
    }
  });

/**
 * Verificar consistência entre múltiplos dados externos
 * Ex: NFs em uma planilha e CNPJs em outra
 */
export const checkDataConsistency = functions
  .https
  .onCall(async (request) => {
    try {
      if (!request.auth) {
        throw new functions.https.HttpsError(
          'unauthenticated',
          'Usuário não autenticado'
        );
      }

      const { tenantId, checks } = request.data as {
        tenantId: string;
        checks: Array<{
          dataType: 'elera-cte' | 'cadastros';
          filePath?: string;
        }>;
      };

      if (!tenantId || !checks || checks.length === 0) {
        throw new functions.https.HttpsError(
          'invalid-argument',
          'tenantId e checks são obrigatórios'
        );
      }

      await requireTenantAccess(tenantId, request.auth);

      const results: Array<{
        dataType: 'elera-cte' | 'cadastros';
        fileName: string;
        successRate: number;
        isValid: boolean;
        totalRows: number;
        validRows: number;
        issues: number;
      }> = [];

      // Validar cada arquivo (apenas tipos conhecidos — caminho sempre resolvido
      // com segurança, ignorando qualquer filePath vindo do cliente)
      for (const check of checks) {
        let validationRules: ValidationRule[] = [];

        if (check.dataType === 'elera-cte') {
          validationRules = ExternalDataQualityValidator.getEleraDataCTERules();
        } else if (check.dataType === 'cadastros') {
          validationRules = ExternalDataQualityValidator.getCadastrosRules();
        } else {
          continue;
        }

        const actualFilePath = resolveSafeFilePath(check.dataType, undefined);

        const report = ExternalDataQualityValidator.validateExcelFile(
          actualFilePath,
          validationRules
        );

        results.push({
          dataType: check.dataType,
          fileName: report.fileName,
          successRate: report.successRate,
          isValid: report.successRate >= 95 && report.summary.errors === 0,
          totalRows: report.totalRows,
          validRows: report.validRows,
          issues: report.summary.totalIssues,
        });
      }

      // Análise de consistência entre dados
      const allValid = results.every((r) => r.isValid);
      const averageSuccessRate =
        results.reduce((sum, r) => sum + r.successRate, 0) / results.length;

      await AuditLogger.log(
        'DATA_CONSISTENCY_CHECK',
        request.auth.uid,
        {
          filesChecked: results.length,
          allValid,
          averageSuccessRate,
        },
        request,
        tenantId
      );

      return {
        success: true,
        data: {
          filesChecked: results.length,
          allValid,
          averageSuccessRate: Math.round(averageSuccessRate * 100) / 100,
          results,
          recommendation: allValid
            ? '✅ Todos os dados estão consistentes e prontos para uso'
            : '⚠️ Alguns dados têm problemas. Revisar antes de usar.',
        },
      };
    } catch (error) {
      console.error('❌ Erro ao verificar consistência:', error);

      if (error instanceof functions.https.HttpsError) {
        throw error;
      }

      throw new functions.https.HttpsError(
        'internal',
        `Erro ao verificar consistência: ${error instanceof Error ? error.message : 'Desconhecido'}`
      );
    }
  });
