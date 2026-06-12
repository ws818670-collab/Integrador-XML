import { useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import type { IntegrationLog } from '../services/xmlService';

function normalizeDateField(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

export function useIntegrationLogs(
  tenantId: string | null | undefined,
  setIntegrationLogs: (logs: IntegrationLog[]) => void,
  setLogsError: (msg: string | null) => void,
  setLogsLoading: (loading: boolean) => void
) {
  useEffect(() => {
    // undefined = hook disabled (ex: admin usa useAdminLogs em vez deste)
    if (tenantId === undefined) return;
    if (!tenantId) {
      setIntegrationLogs([]);
      setLogsLoading(false);
      return;
    }

    setLogsLoading(true);
    setLogsError(null);

    const q = query(
      collection(firestore, `tenants/${tenantId}/integration_logs`),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const logs = snapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            ...data,
            id: doc.id,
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);
}
