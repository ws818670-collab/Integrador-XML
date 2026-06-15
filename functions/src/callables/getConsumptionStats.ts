import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

interface ConsumptionStatItem {
  tenantId: string;
  clientName: string;
  totals: {
    total: number;
    confirmed: number;
    failed: number;
    pending: number;
    modelo55: number;
    modelo57: number;
  };
}

function safeNumber(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

export const getConsumptionStats = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
  }

  const { months } = request.data as { months?: unknown };

  if (!Array.isArray(months) || months.length === 0 || months.length > 12) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'months deve ser um array de 1 a 12 strings no formato YYYY-MM'
    );
  }

  const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
  if (!months.every((m) => typeof m === 'string' && monthPattern.test(m))) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Cada item de months deve estar no formato YYYY-MM com mês entre 01 e 12'
    );
  }

  const db = admin.firestore();
  const isAdmin = request.auth.token.role === 'admin';

  // Montar lista de { tenantId, clientName }
  let tenantList: { tenantId: string; clientName: string }[] = [];

  if (isAdmin) {
    const tenantsSnap = await db.collection('tenants').get();
    tenantList = tenantsSnap.docs.map((doc) => ({
      tenantId: doc.id,
      clientName: (doc.data()?.name as string) || (doc.data()?.displayName as string) || doc.id,
    }));
  } else {
    const userDoc = await db.collection('users').doc(request.auth.uid).get();
    const userData = userDoc.data() || {};
    const allowedIds: string[] = (userData.allowedClientIds as string[]) || (userData.clientIds as string[]) || [];
    const uniqueIds = [...new Set(allowedIds)];

    const tenantDocs = await Promise.allSettled(
      uniqueIds.map((id) => db.collection('tenants').doc(id).get())
    );

    tenantList = uniqueIds.map((id, i) => {
      const result = tenantDocs[i];
      const name =
        result.status === 'fulfilled'
          ? (result.value.data()?.name as string) || (result.value.data()?.displayName as string) || id
          : id;
      return { tenantId: id, clientName: name };
    });
  }

  // Agregar stats de todos os meses para cada tenant
  const statResults = await Promise.allSettled(
    tenantList.map(async ({ tenantId, clientName }) => {
      const monthDocs = await Promise.allSettled(
        (months as string[]).map((month) =>
          db.collection('tenants').doc(tenantId).collection('consumption_stats').doc(month).get()
        )
      );

      const totals = { total: 0, confirmed: 0, failed: 0, pending: 0, modelo55: 0, modelo57: 0 };

      for (const result of monthDocs) {
        if (result.status === 'fulfilled' && result.value.exists) {
          const d = result.value.data() || {};
          totals.total += safeNumber(d.total);
          totals.confirmed += safeNumber(d.confirmed);
          totals.failed += safeNumber(d.failed);
          totals.modelo55 += safeNumber(d.modelo55);
          totals.modelo57 += safeNumber(d.modelo57);
        }
      }

      totals.pending = Math.max(0, totals.total - totals.confirmed - totals.failed);

      return { tenantId, clientName, totals } as ConsumptionStatItem;
    })
  );

  const stats: ConsumptionStatItem[] = statResults
    .filter((r): r is PromiseFulfilledResult<ConsumptionStatItem> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((s) => s.totals.total > 0)
    .sort((a, b) => b.totals.total - a.totals.total);

  return { stats, monthsQueried: months as string[] };
});
