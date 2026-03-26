/**
 * TaskQueueManager - Gerencia filas assíncronas com Cloud Tasks
 * Implementa retry exponencial e processamento em background
 * Created: 2026-02-12
 */

import * as admin from 'firebase-admin';
import { CloudTasksClient } from '@google-cloud/tasks';

interface QueuedTask {
  integrationId: string;
  tenantId: string;
  modelo: '55' | '57';
  attempt: number;
  timestamp: admin.firestore.FieldValue;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  error?: string;
  nextRetryAt?: admin.firestore.Timestamp;
}

export class TaskQueueManager {
  private static instance: TaskQueueManager;
  private tasksClient: CloudTasksClient | null = null;
  private projectId: string = process.env.GCLOUD_PROJECT || 'integrador-xml';
  private queueName: string = 'polling-queue';
  private location: string = 'us-central1';
  // Agenda fixa solicitada: 10s, 1m, 3m, 5m e 10m
  private pollingScheduleSeconds: number[] = [10, 60, 180, 300, 600];
  private maxAttempts: number = this.pollingScheduleSeconds.length;

  private constructor() {}

  static getInstance(): TaskQueueManager {
    if (!TaskQueueManager.instance) {
      TaskQueueManager.instance = new TaskQueueManager();
    }
    return TaskQueueManager.instance;
  }

  /**
   * Inicializa cliente Cloud Tasks (lazy initialization)
   */
  private getTasksClient(): CloudTasksClient {
    if (!this.tasksClient) {
      this.tasksClient = new CloudTasksClient();
    }
    return this.tasksClient;
  }

  /**
   * Enfileira task de polling para Avalara com retry exponencial
   * @param tenantId ID do tenant
   * @param integrationId ID da integração/log
   * @param modelo NFe modelo (55 ou 57)
   * @param delaySeconds Delay antes de processar (default: 2s)
   * @returns ID da task criada
   */
  async enqueuePollingTask(
    tenantId: string,
    integrationId: string,
    modelo: '55' | '57',
    delaySeconds?: number,
    attempt: number = 1
  ): Promise<string> {
    try {
      const tasksClient = this.getTasksClient();
      const db = admin.firestore();
      
      const parent = tasksClient.queuePath(
        this.projectId,
        this.location,
        this.queueName
      );

      const safeAttempt = Math.min(Math.max(attempt, 1), this.maxAttempts);
      const scheduledDelaySeconds = delaySeconds ?? this.getDelayForAttempt(safeAttempt);

      // Calcular próxima execução
      const scheduleTime = new Date();
      scheduleTime.setSeconds(scheduleTime.getSeconds() + scheduledDelaySeconds);

      // Construir payload da task
      const task = {
        httpRequest: {
          headers: { 'Content-Type': 'application/json' },
          httpMethod: 'POST' as const,
          url: `https://us-central1-${this.projectId}.cloudfunctions.net/processPollingTask`,
          body: Buffer.from(
            JSON.stringify({
              tenantId,
              integrationId,
              modelo,
              attempt: safeAttempt
            })
          ).toString('base64')
        },
        scheduleTime: {
          seconds: Math.floor(scheduleTime.getTime() / 1000)
        }
      };

      // Criar task
      const [response] = await tasksClient.createTask({ parent, task } as any);
      const taskName = response.name || '';
      const taskId = taskName.split('/').pop() || 'unknown';

      // Registrar task no Firestore para rastreamento
      const taskData: QueuedTask = {
        integrationId,
        tenantId,
        modelo,
        attempt: safeAttempt,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        status: 'queued',
        nextRetryAt: admin.firestore.Timestamp.fromDate(scheduleTime)
      };

      await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .doc(integrationId)
        .set(taskData, { merge: true });

      console.log(`✅ Task enfileirada: ${taskId} para integração ${integrationId}`);
      return taskId;
    } catch (error: any) {
      console.error('❌ Erro ao enfileirar task:', error.message);
      throw new Error(`Falha ao enfileirar task: ${error.message}`);
    }
  }

  /**
   * Enfileira retry com backoff exponencial
   * @param tenantId ID do tenant
   * @param integrationId ID da integração
   * @param modelo NFe modelo
   * @param currentAttempt Tentativa atual (para calcular backoff)
   * @returns true se reenfileirado, false se superou maxAttempts
   */
  async enqueueRetry(
    tenantId: string,
    integrationId: string,
    modelo: '55' | '57',
    currentAttempt: number,
    errorMessage?: string
  ): Promise<boolean> {
    try {
      // Verificar se excedeu número máximo de tentativas
      if (currentAttempt >= this.maxAttempts) {
        console.warn(
          `⚠️  Integração ${integrationId} excedeu ${this.maxAttempts} tentativas`
        );
        return false;
      }

      const nextAttempt = currentAttempt + 1;
      const delaySeconds = this.getDelayForAttempt(nextAttempt);

      // Reenfileirar com tentativa correta e agenda fixa
      await this.enqueuePollingTask(tenantId, integrationId, modelo, delaySeconds, nextAttempt);

      // Atualizar record da task no Firestore
      const db = admin.firestore();
      await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .doc(integrationId)
        .update({
          attempt: nextAttempt,
          status: 'queued',
          error: errorMessage,
          lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
          nextRetryAt: admin.firestore.Timestamp.fromDate(
            new Date(Date.now() + delaySeconds * 1000)
          )
        });

      console.log(
        `♻️  Retry enfileirado para ${integrationId}: tentativa ${nextAttempt}/${this.maxAttempts} em ${delaySeconds}s`
      );
      return true;
    } catch (error: any) {
      console.error('❌ Erro ao reenfileirar retry:', error.message);
      throw error;
    }
  }

  /**
   * Marca task como concluída no Firestore
   */
  async markTaskCompleted(
    tenantId: string,
    integrationId: string,
    result?: any
  ): Promise<void> {
    try {
      const db = admin.firestore();
      await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .doc(integrationId)
        .update({
          status: 'completed',
          completedAt: admin.firestore.FieldValue.serverTimestamp(),
          result
        });

      console.log(`✅ Task marcada como completa: ${integrationId}`);
    } catch (error: any) {
      console.error('❌ Erro ao marcar task como completa:', error.message);
    }
  }

  /**
   * Marca task como falhada após exceder tentativas
   */
  async markTaskFailed(
    tenantId: string,
    integrationId: string,
    errorMessage: string,
    attempt: number
  ): Promise<void> {
    try {
      const db = admin.firestore();
      await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .doc(integrationId)
        .update({
          status: 'failed',
          failedAt: admin.firestore.FieldValue.serverTimestamp(),
          error: errorMessage,
          finalAttempt: attempt
        });

      console.error(
        `❌ Task marcada como falhada após ${attempt} tentativas: ${integrationId}`
      );
    } catch (error: any) {
      console.error('❌ Erro ao marcar task como falhada:', error.message);
    }
  }

  /**
   * Recupera informações de uma task
   */
  async getTaskInfo(
    tenantId: string,
    integrationId: string
  ): Promise<QueuedTask | null> {
    try {
      const db = admin.firestore();
      const doc = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .doc(integrationId)
        .get();

      return doc.exists ? (doc.data() as QueuedTask) : null;
    } catch (error: any) {
      console.error('❌ Erro ao recuperar info da task:', error.message);
      return null;
    }
  }

  /**
   * Obtém todas tasks de um status específico
   */
  async getTasksByStatus(
    tenantId: string,
    status: 'queued' | 'processing' | 'completed' | 'failed'
  ): Promise<QueuedTask[]> {
    try {
      const db = admin.firestore();
      const snapshot = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .where('status', '==', status)
        .get();

      return snapshot.docs.map(doc => doc.data() as QueuedTask);
    } catch (error: any) {
      console.error(`❌ Erro ao listar tasks com status ${status}:`, error.message);
      return [];
    }
  }

  /**
   * Limpa tasks antigas (completadas/falhadas > 30 dias)
   */
  async cleanupOldTasks(tenantId: string, daysOld: number = 30): Promise<number> {
    try {
      const db = admin.firestore();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      // Deletar completadas antigas
      const completedSnapshot = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .where('status', '==', 'completed')
        .where('completedAt', '<', admin.firestore.Timestamp.fromDate(cutoffDate))
        .get();

      let deletedCount = 0;
      const batch = db.batch();

      completedSnapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
        deletedCount++;
      });

      // Deletar falhadas antigas
      const failedSnapshot = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('queued_tasks')
        .where('status', '==', 'failed')
        .where('failedAt', '<', admin.firestore.Timestamp.fromDate(cutoffDate))
        .get();

      failedSnapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
        deletedCount++;
      });

      await batch.commit();
      console.log(`🗑️  Limpeza: ${deletedCount} tasks antigas removidas`);
      return deletedCount;
    } catch (error: any) {
      console.error('❌ Erro ao limpar tasks antigas:', error.message);
      return 0;
    }
  }

  /**
   * Calcula delay exponencial com jitter
   * @param attempt Número da tentativa (1-indexed)
   * @returns Delay em segundos
   */
  calculateBackoffDelay(attempt: number): number {
    return this.getDelayForAttempt(attempt);
  }

  private getDelayForAttempt(attempt: number): number {
    const index = Math.min(Math.max(attempt, 1), this.maxAttempts) - 1;
    return this.pollingScheduleSeconds[index];
  }

  /**
   * Getter para configurações (útil para testes)
   */
  getConfig() {
    return {
      projectId: this.projectId,
      queueName: this.queueName,
      location: this.location,
      maxAttempts: this.maxAttempts,
        initialDelaySeconds: this.pollingScheduleSeconds[0],
        maxDelaySeconds: this.pollingScheduleSeconds[this.pollingScheduleSeconds.length - 1]
    };
  }
}

export default TaskQueueManager.getInstance();
