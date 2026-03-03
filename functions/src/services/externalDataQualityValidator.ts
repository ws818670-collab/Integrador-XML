/**
 * Validador de Qualidade de Dados Externos
 * 
 * Valida planilhas/dados auxiliares (ELERA, CADASTROS, etc)
 * antes de serem aplicados nos mapeamentos.
 */

import * as XLSX from 'xlsx';
import * as fs from 'fs';

export interface ValidationRule {
  field: string;
  required: boolean;
  format?: 'date' | 'cnpj' | 'number' | 'text' | 'email';
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  customValidator?: (value: any) => boolean;
}

export interface DataQualityIssue {
  row: number;
  field: string;
  value: any;
  issue: string;
  severity: 'error' | 'warning' | 'info';
}

export interface DataQualityReport {
  fileName: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  successRate: number;
  issues: DataQualityIssue[];
  structureValid: boolean;
  missingColumns: string[];
  duplicateKeys: { field: string; value: any; count: number }[];
  summary: {
    totalIssues: number;
    errors: number;
    warnings: number;
    infos: number;
  };
  validationTime: number;
}

export class ExternalDataQualityValidator {
  /**
   * Valida um arquivo Excel conforme regras especificadas
   */
  static validateExcelFile(
    filePath: string,
    rules: ValidationRule[],
    options?: {
      checkDuplicates?: string[]; // campos para verificar duplicatas
      dateFormat?: string; // formato esperado de data
      sheetIndex?: number; // qual aba ler (padrão: 0)
    }
  ): DataQualityReport {
    const startTime = Date.now();
    const report: DataQualityReport = {
      fileName: filePath.split(/[\\/]/).pop() || 'unknown',
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      successRate: 0,
      issues: [],
      structureValid: false,
      missingColumns: [],
      duplicateKeys: [],
      summary: {
        totalIssues: 0,
        errors: 0,
        warnings: 0,
        infos: 0,
      },
      validationTime: 0,
    };

    try {
      // 1. Verificar se arquivo existe
      if (!fs.existsSync(filePath)) {
        report.issues.push({
          row: 0,
          field: 'file',
          value: filePath,
          issue: `Arquivo não encontrado: ${filePath}`,
          severity: 'error',
        });
        report.summary.totalIssues++;
        report.summary.errors++;
        report.validationTime = Date.now() - startTime;
        return report;
      }

      // 2. Ler arquivo Excel
      let workbook: XLSX.WorkBook;
      try {
        workbook = XLSX.readFile(filePath);
      } catch (err) {
        report.issues.push({
          row: 0,
          field: 'file',
          value: filePath,
          issue: `Erro ao ler arquivo: ${err instanceof Error ? err.message : 'Desconhecido'}`,
          severity: 'error',
        });
        report.summary.totalIssues++;
        report.summary.errors++;
        report.validationTime = Date.now() - startTime;
        return report;
      }

      // 3. Selecionar aba
      const sheetIndex = options?.sheetIndex ?? 0;
      if (sheetIndex >= workbook.SheetNames.length) {
        report.issues.push({
          row: 0,
          field: 'sheet',
          value: sheetIndex,
          issue: `Aba ${sheetIndex} não encontrada. Total de abas: ${workbook.SheetNames.length}`,
          severity: 'error',
        });
        report.summary.totalIssues++;
        report.summary.errors++;
        report.validationTime = Date.now() - startTime;
        return report;
      }

      const sheetName = workbook.SheetNames[sheetIndex];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];

      if (data.length === 0) {
        report.issues.push({
          row: 0,
          field: 'data',
          value: null,
          issue: 'Arquivo vazio ou sem dados',
          severity: 'error',
        });
        report.summary.totalIssues++;
        report.summary.errors++;
        report.validationTime = Date.now() - startTime;
        return report;
      }

      // 4. Validar estrutura (cabeçalho)
      const headerRow = data[0] as string[];
      const requiredFields = rules.filter((r) => r.required).map((r) => r.field);

      const headerLowercase = headerRow.map((h) => (h ? h.toLowerCase() : ''));
      const missingColumns: string[] = [];

      for (const field of requiredFields) {
        const found = headerLowercase.some((h) =>
          h && (h === field.toLowerCase() || h.includes(field.toLowerCase()))
        );
        if (!found) {
          missingColumns.push(field);
        }
      }

      if (missingColumns.length > 0) {
        report.missingColumns = missingColumns;
        report.issues.push({
          row: 1,
          field: 'header',
          value: missingColumns,
          issue: `Colunas obrigatórias faltando: ${missingColumns.join(', ')}`,
          severity: 'error',
        });
        report.summary.totalIssues++;
        report.summary.errors++;
      }

      report.structureValid = missingColumns.length === 0;

      // 5. Validar dados (linhas)
      report.totalRows = data.length - 1; // Menos cabeçalho
      const duplicateMap = new Map<string, any[]>();

      for (let rowIdx = 1; rowIdx < data.length; rowIdx++) {
        const row = data[rowIdx];
        let rowHasErrors = false;

        // Validar cada campo contra as regras
        for (let colIdx = 0; colIdx < headerRow.length; colIdx++) {
          const fieldName = headerRow[colIdx];
          const fieldValue = row[colIdx];
          const rule = rules.find(
            (r) =>
              r.field.toLowerCase() === fieldName.toLowerCase() ||
              fieldName.toLowerCase().includes(r.field.toLowerCase())
          );

          if (!rule) continue;

          // Validação: campo obrigatório
          if (rule.required && (fieldValue === undefined || fieldValue === null || fieldValue === '')) {
            report.issues.push({
              row: rowIdx + 1,
              field: fieldName,
              value: fieldValue,
              issue: `Campo obrigatório vazio`,
              severity: 'error',
            });
            report.summary.totalIssues++;
            report.summary.errors++;
            rowHasErrors = true;
            continue;
          }

          if (fieldValue === undefined || fieldValue === null || fieldValue === '') {
            continue;
          }

          // Validação: formato
          if (rule.format) {
            const formatValid = this.validateFormat(fieldValue, rule.format);
            if (!formatValid) {
              report.issues.push({
                row: rowIdx + 1,
                field: fieldName,
                value: fieldValue,
                issue: `Formato inválido. Esperado: ${rule.format}`,
                severity: 'error',
              });
              report.summary.totalIssues++;
              report.summary.errors++;
              rowHasErrors = true;
              continue;
            }
          }

          // Validação: comprimento
          if (rule.minLength && String(fieldValue).length < rule.minLength) {
            report.issues.push({
              row: rowIdx + 1,
              field: fieldName,
              value: fieldValue,
              issue: `Muito curto. Mínimo: ${rule.minLength} caracteres`,
              severity: 'warning',
            });
            report.summary.totalIssues++;
            report.summary.warnings++;
          }

          if (rule.maxLength && String(fieldValue).length > rule.maxLength) {
            report.issues.push({
              row: rowIdx + 1,
              field: fieldName,
              value: fieldValue,
              issue: `Muito longo. Máximo: ${rule.maxLength} caracteres`,
              severity: 'warning',
            });
            report.summary.totalIssues++;
            report.summary.warnings++;
          }

          // Validação: padrão regex
          if (rule.pattern && !rule.pattern.test(String(fieldValue))) {
            report.issues.push({
              row: rowIdx + 1,
              field: fieldName,
              value: fieldValue,
              issue: `Não atende padrão: ${rule.pattern}`,
              severity: 'warning',
            });
            report.summary.totalIssues++;
            report.summary.warnings++;
          }

          // Validação: custom
          if (rule.customValidator && !rule.customValidator(fieldValue)) {
            report.issues.push({
              row: rowIdx + 1,
              field: fieldName,
              value: fieldValue,
              issue: `Validação customizada falhou`,
              severity: 'error',
            });
            report.summary.totalIssues++;
            report.summary.errors++;
            rowHasErrors = true;
          }
        }

        if (!rowHasErrors) {
          report.validRows++;
        } else {
          report.invalidRows++;
        }
      }

      // 6. Validar duplicatas
      if (options?.checkDuplicates && options.checkDuplicates.length > 0) {
        for (const duplicateField of options.checkDuplicates) {
          const fieldIdx = headerLowercase.findIndex((h) =>
            h && h.toLowerCase() === duplicateField.toLowerCase()
          );

          if (fieldIdx === -1) continue;

          const valueMap = new Map<string, number>();
          for (let rowIdx = 1; rowIdx < data.length; rowIdx++) {
            const value = String(data[rowIdx][fieldIdx] || '').trim();
            if (!value) continue;

            valueMap.set(value, (valueMap.get(value) || 0) + 1);
          }

          // Registrar duplicatas
          for (const [value, count] of valueMap) {
            if (count > 1) {
              report.duplicateKeys.push({
                field: duplicateField,
                value,
                count,
              });

              report.issues.push({
                row: 0,
                field: duplicateField,
                value,
                issue: `Valor duplicado ${count} vezes: "${value}"`,
                severity: 'warning',
              });
              report.summary.totalIssues++;
              report.summary.warnings++;
            }
          }
        }
      }

      // 7. Calcular taxa de sucesso
      report.successRate =
        report.totalRows > 0
          ? Math.round((report.validRows / report.totalRows) * 10000) / 100
          : 100;
    } catch (error) {
      report.issues.push({
        row: 0,
        field: 'validator',
        value: null,
        issue: `Erro inesperado: ${error instanceof Error ? error.message : 'Desconhecido'}`,
        severity: 'error',
      });
      report.summary.totalIssues++;
      report.summary.errors++;
    }

    report.validationTime = Date.now() - startTime;
    return report;
  }

  /**
   * Valida formato de um valor
   */
  private static validateFormat(value: any, format: string): boolean {
    const strValue = String(value).trim();

    switch (format) {
      case 'date':
        // Aceita: YYYY-MM-DD, DD/MM/YYYY, Excel date number
        if (typeof value === 'number') {
          return value > 0 && value < 100000; // Excel date code
        }
        const dateRegex = /^\d{4}-\d{2}-\d{2}$|^\d{2}\/\d{2}\/\d{4}$/;
        return dateRegex.test(strValue);

      case 'cnpj':
        // Remove formatação e valida
        const cnpj = strValue.replace(/\D/g, '');
        if (cnpj.length !== 14) return false;
        // Simples check: não pode ser tudo 0 ou tudo 1, etc.
        return !/^(\d)\1{13}$/.test(cnpj);

      case 'number':
        return !isNaN(parseFloat(strValue)) && isFinite(Number(strValue));

      case 'email':
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(strValue);

      case 'text':
        return strValue.length > 0;

      default:
        return true;
    }
  }

  /**
   * Gera relatório de qualidade para análise
   */
  static generateQualitySummary(report: DataQualityReport): string {
    const lines: string[] = [];

    lines.push(`📊 Relatório de Qualidade de Dados`);
    lines.push(`Arquivo: ${report.fileName}`);
    lines.push(`Data: ${new Date().toLocaleString('pt-BR')}`);
    lines.push('');

    lines.push('📈 Estatísticas:');
    lines.push(`  • Total de linhas: ${report.totalRows}`);
    lines.push(`  • Linhas válidas: ${report.validRows}`);
    lines.push(`  • Linhas inválidas: ${report.invalidRows}`);
    lines.push(`  • Taxa de sucesso: ${report.successRate}%`);
    lines.push('');

    lines.push('✓ Estrutura:');
    lines.push(`  • Válida: ${report.structureValid ? 'SIM' : 'NÃO'}`);
    if (report.missingColumns.length > 0) {
      lines.push(`  • Colunas faltando: ${report.missingColumns.join(', ')}`);
    }
    lines.push('');

    lines.push('⚠️ Problemas:');
    lines.push(`  • Total de issues: ${report.summary.totalIssues}`);
    lines.push(`  • Erros: ${report.summary.errors}`);
    lines.push(`  • Avisos: ${report.summary.warnings}`);
    lines.push(`  • Informativos: ${report.summary.infos}`);
    lines.push('');

    if (report.duplicateKeys.length > 0) {
      lines.push('🔄 Valores Duplicados:');
      for (const dup of report.duplicateKeys) {
        lines.push(`  • ${dup.field}: "${dup.value}" (${dup.count}x)`);
      }
      lines.push('');
    }

    if (report.issues.length > 0 && report.issues.length <= 20) {
      lines.push('📝 Detalhes dos Problemas:');
      for (const issue of report.issues) {
        if (issue.row === 0) {
          lines.push(
            `  [${issue.severity.toUpperCase()}] ${issue.field}: ${issue.issue}`
          );
        } else {
          lines.push(
            `  [${issue.severity.toUpperCase()}] Linha ${issue.row}, ${issue.field}: ${issue.issue}`
          );
        }
      }
    }

    lines.push('');
    lines.push(`⏱️ Tempo de validação: ${report.validationTime}ms`);

    return lines.join('\n');
  }

  /**
   * Regras padrão para DADOS CTE - ELERA.xlsx
   */
  static getEleraDataCTERules(): ValidationRule[] {
    return [
      {
        field: 'numero',
        required: true,
        format: 'number',
        customValidator: (val) => /^\d{1,10}$/.test(String(val)),
      },
      {
        field: 'data entrada',
        required: true,
        format: 'date',
      },
      {
        field: 'cfop',
        required: true,
        format: 'number',
        customValidator: (val) => /^[1-9]\d{3}$/.test(String(val).trim()),
      },
    ];
  }

  /**
   * Regras padrão para CADASTROS.xlsx
   */
  static getCadastrosRules(): ValidationRule[] {
    return [
      {
        field: 'cnpj',
        required: true,
        format: 'cnpj',
        minLength: 14,
      },
      {
        field: 'codigo empresa',
        required: true,
        format: 'text',
        minLength: 1,
        maxLength: 50,
      },
      {
        field: 'estabelecimento',
        required: true,
        format: 'text',
        minLength: 1,
        maxLength: 50,
      },
    ];
  }
}
