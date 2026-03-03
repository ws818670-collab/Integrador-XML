/**
 * Tipos compartilhados do sistema
 */

export interface XMLFile {
  id: string;
  name: string;
  size: number;
  modelo?: '55' | '57';
  filePath?: string;
  uploadedAt: Date;
  file: File;
}

export interface BatchFileResult {
  fileName: string;
  modelo: '55' | '57';
  status: 'pending' | 'processing' | 'success' | 'failed';
  correlationId?: string;
  message?: string;
  technicalLogs?: string[];
}
