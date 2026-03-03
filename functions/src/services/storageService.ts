// Serviço para gerenciar XMLs no Storage do Firebase

import * as admin from 'firebase-admin';

export class StorageService {
  private bucket: any;

  constructor() {
    this.bucket = admin.storage().bucket('integrador-xml-xmlfiles');
  }

  /**
   * Upload de XML com tenant isolation
   * Path: /{tenantId}/nfe-55/{fileName} ou /{tenantId}/nfe-57/{fileName}
   */
  async uploadXML(
    modelo: '55' | '57',
    fileName: string,
    content: string,
    tenantId?: string
  ): Promise<string> {
    const folderPath = modelo === '55' ? 'nfe-55' : 'nfe-57';
    
    // Se tenantId fornecido, usar path isolado
    const filePath = tenantId 
      ? `${tenantId}/${folderPath}/${fileName}`
      : `${folderPath}/${fileName}`; // Legacy path (sem tenant)

    const file = this.bucket.file(filePath);
    await file.save(content, {
      metadata: {
        contentType: 'application/xml',
        ...(tenantId && { tenantId }) // Armazenar tenantId nos metadados
      }
    });

    return filePath;
  }

  async getXML(filePath: string): Promise<string> {
    const file = this.bucket.file(filePath);
    const [content] = await file.download();
    return content.toString('utf-8');
  }

  /**
   * Listar XMLs de um tenant específico
   */
  async listXMLs(modelo: '55' | '57', tenantId?: string): Promise<string[]> {
    const folderPath = modelo === '55' ? 'nfe-55' : 'nfe-57';
    
    // Prefix com tenant: {tenantId}/nfe-55/ ou sem tenant: nfe-55/ (legacy)
    const prefix = tenantId ? `${tenantId}/${folderPath}` : folderPath;
    
    const [files] = await this.bucket.getFiles({ prefix });

    return files
      .filter((file: any) => !file.name.endsWith('/'))
      .map((file: any) => file.name);
  }

  async deleteXML(filePath: string): Promise<void> {
    const file = this.bucket.file(filePath);
    await file.delete();
  }

  async getFileMetadata(filePath: string): Promise<any> {
    const file = this.bucket.file(filePath);
    const [metadata] = await file.getMetadata();
    return metadata;
  }

  async saveJSON(filePath: string, content: string, tenantId?: string): Promise<void> {
    const file = this.bucket.file(filePath);
    await file.save(content, {
      metadata: {
        contentType: 'application/json',
        ...(tenantId && { tenantId })
      }
    });
  }
}
