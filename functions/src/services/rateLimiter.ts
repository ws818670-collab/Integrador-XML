/**
 * Rate limiting simples baseado em contador no Firestore (janela fixa).
 *
 * Por quê: nenhuma callable do projeto tinha limite de chamadas por
 * usuário/tenant — endpoints que custam dinheiro (chamadas reais à API da
 * Avalara) ou recursos (upload/conversão de XML) podiam ser chamados em loop
 * sem nenhuma barreira. Isto não substitui App Check nem um rate limiter de
 * borda (Cloud Armor), mas fecha o abuso mais óbvio: um usuário autenticado
 * (ou um script com credenciais válidas) martelando a mesma callable.
 */

import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';

interface RateLimitOptions {
  /** Nome curto e estável da ação (ex.: 'uploadXML') — vira parte da chave. */
  action: string;
  /** Identificador do chamador (uid). Cada uid tem seu próprio contador. */
  uid: string;
  /** Máximo de chamadas permitidas dentro da janela. */
  maxCalls: number;
  /** Duração da janela, em segundos. */
  windowSeconds: number;
}

function getDb() {
  return admin.firestore();
}

/**
 * Incrementa o contador da janela atual e lança 'resource-exhausted' se o
 * limite já foi atingido. Usa uma transação para evitar corrida entre
 * chamadas concorrentes do mesmo usuário.
 */
export async function enforceRateLimit({ action, uid, maxCalls, windowSeconds }: RateLimitOptions): Promise<void> {
  const db = getDb();
  const windowId = Math.floor(Date.now() / (windowSeconds * 1000));
  const docId = `${action}_${uid}_${windowId}`;
  const ref = db.collection('_rate_limits').doc(docId);

  const allowed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? (snap.data()?.count as number) || 0 : 0;

    if (current >= maxCalls) {
      return false;
    }

    tx.set(
      ref,
      {
        count: current + 1,
        action,
        uid,
        windowId,
        // TTL de limpeza (requer política de expiração no campo `expiresAt`
        // configurada no console do Firestore para remoção automática).
        expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + windowSeconds * 1000 * 2),
        updatedAt: admin.firestore.Timestamp.now(),
      },
      { merge: true }
    );

    return true;
  });

  if (!allowed) {
    throw new functions.https.HttpsError(
      'resource-exhausted',
      `Limite de ${maxCalls} chamadas a "${action}" por ${windowSeconds}s excedido. Aguarde alguns instantes e tente novamente.`
    );
  }
}
