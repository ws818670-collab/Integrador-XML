import type { XMLFile } from '../types/common';
import type { Environment } from '../context/AppContext';

export interface ProductionConfirmData {
  clientLabel: string;
  environmentLabel: string;
  totalFiles: number;
  modelosResumo: string;
  cteOperacao: 'Entrada' | 'Saida' | 'N/A';
  previewText: string;
}

export function createProductionConfirmData(
  clientName: string,
  uploadedFiles: XMLFile[],
  selectedModelo: '55' | '57',
  cteOperacao: 0 | 1 | null
): ProductionConfirmData {
  const modelosResumo = selectedModelo === '55' ? 'NF-e (Modelo 55)' : 'CT-e (Modelo 57)';
  const cteOpLabel = cteOperacao === 0 ? 'Entrada' : cteOperacao === 1 ? 'Saida' : 'N/A';

  return {
    clientLabel: clientName || 'Desconhecido',
    environmentLabel: 'Production',
    totalFiles: uploadedFiles.length,
    modelosResumo,
    cteOperacao: cteOpLabel as 'Entrada' | 'Saida' | 'N/A',
    previewText: `${uploadedFiles.length} arquivo(s) - ${modelosResumo}`,
  };
}
