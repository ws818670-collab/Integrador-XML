/**
 * Serviço para gerenciar secrets no Google Secret Manager
 * Armazena clientSecret da Avalara de forma segura sem exposição ao frontend
 */

import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

export class SecretManagerService {
  private client: SecretManagerServiceClient;
  private projectId: string;

  constructor() {
    this.client = new SecretManagerServiceClient();
    this.projectId = process.env.GCLOUD_PROJECT || 'integrador-xml';
  }

  /**
   * Gera nome do secret baseado em tenantId e environment
   * Formato: avalara-{tenantId}-{environment}
   */
  private getSecretName(tenantId: string, environment: 'sandbox' | 'production'): string {
    return `avalara-${tenantId}-${environment}`;
  }

  /**
   * Gera path completo do secret
   */
  private getSecretPath(secretName: string): string {
    return `projects/${this.projectId}/secrets/${secretName}`;
  }

  /**
   * Salva clientSecret no Secret Manager
   * Cria o secret se não existir, ou adiciona nova versão se existir
   */
  async saveSecret(
    tenantId: string,
    environment: 'sandbox' | 'production',
    clientSecret: string
  ): Promise<void> {
    const secretName = this.getSecretName(tenantId, environment);
    const parent = `projects/${this.projectId}`;

    try {
      // Tentar criar o secret (se não existir)
      await this.client.createSecret({
        parent,
        secretId: secretName,
        secret: {
          replication: {
            automatic: {},
          },
        },
      });
      console.log(`✅ Secret criado: ${secretName}`);
    } catch (error: any) {
      // Se já existir, ignora erro (ALREADY_EXISTS)
      if (!error.message?.includes('ALREADY_EXISTS')) {
        console.error(`❌ Erro ao criar secret: ${error.message}`);
        throw error;
      }
      console.log(`ℹ️ Secret já existe: ${secretName}`);
    }

    // Adicionar versão com o valor do secret
    const secretPath = this.getSecretPath(secretName);
    await this.client.addSecretVersion({
      parent: secretPath,
      payload: {
        data: Buffer.from(clientSecret, 'utf8'),
      },
    });

    console.log(`✅ Secret salvo: ${secretName}`);
  }

  /**
   * Recupera clientSecret do Secret Manager
   * Retorna a versão mais recente (latest)
   */
  async getSecret(
    tenantId: string,
    environment: 'sandbox' | 'production'
  ): Promise<string | null> {
    const secretName = this.getSecretName(tenantId, environment);
    const versionPath = `projects/${this.projectId}/secrets/${secretName}/versions/latest`;

    try {
      const [version] = await this.client.accessSecretVersion({
        name: versionPath,
      });

      if (!version.payload?.data) {
        console.warn(`⚠️ Secret vazio: ${secretName}`);
        return null;
      }

      // payload.data é Uint8Array, converter para string
      const clientSecret = Buffer.from(version.payload.data).toString('utf8');
      console.log(`✅ Secret recuperado: ${secretName}`);
      return clientSecret;
    } catch (error: any) {
      if (error.code === 5) {
        // NOT_FOUND
        console.warn(`⚠️ Secret não encontrado: ${secretName}`);
        return null;
      }
      console.error(`❌ Erro ao buscar secret: ${error.message}`);
      throw error;
    }
  }

  /**
   * Deleta secret do Secret Manager (todas as versões)
   */
  async deleteSecret(
    tenantId: string,
    environment: 'sandbox' | 'production'
  ): Promise<void> {
    const secretName = this.getSecretName(tenantId, environment);
    const secretPath = this.getSecretPath(secretName);

    try {
      await this.client.deleteSecret({
        name: secretPath,
      });
      console.log(`✅ Secret deletado: ${secretName}`);
    } catch (error: any) {
      if (error.code === 5) {
        // NOT_FOUND
        console.warn(`⚠️ Secret não encontrado para deletar: ${secretName}`);
        return;
      }
      console.error(`❌ Erro ao deletar secret: ${error.message}`);
      throw error;
    }
  }

  /**
   * Verifica se secret existe
   */
  async secretExists(
    tenantId: string,
    environment: 'sandbox' | 'production'
  ): Promise<boolean> {
    const secretName = this.getSecretName(tenantId, environment);
    const secretPath = this.getSecretPath(secretName);

    try {
      await this.client.getSecret({
        name: secretPath,
      });
      return true;
    } catch (error: any) {
      if (error.code === 5) {
        // NOT_FOUND
        return false;
      }
      throw error;
    }
  }
}
