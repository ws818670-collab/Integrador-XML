import { useEffect } from 'react';
import { collectionGroup, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import type { IntegrationLog } from '../services/xmlService';

function normalizeDateField(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

export function useAdminLogs(
  enabled: boolean,
  setIntegrationLogs: (logs: IntegrationLog[]) => void,
  setLogsError: (msg: string | null) => void,
  setLogsLoading: (loading: boolean) => void
) {
  useEffect(() => {
    if (!enabled) return;
    setLogsLoading(true);
    setLogsError(null);
    const q = query(
      collectionGroup(firestore, 'integration_logs'),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const logs = snapshot.docs.map((doc) => {
          const data = doc.data();
          const tenantId =
            (data['tenantId'] as string | undefined) ??
            doc.ref.parent.parent?.id ??
            '';
          return {
            ...data,
            id: doc.id,
            tenantId,
            createdAt: normalizeDateField(data['createdAt']),
            updatedAt: normalizeDateField(data['updatedAt']),
          } as IntegrationLog;
        });
        setIntegrationLogs(logs);
        setLogsLoading(false);
      },
      (error) => {
        setLogsError(error.message);
        setLogsLoading(false);
      }
    );
    return () => unsubscribe();
  }, [enabled]);
}
