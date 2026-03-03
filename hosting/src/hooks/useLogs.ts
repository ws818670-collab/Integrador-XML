import { useState, useCallback } from 'react';
import { fetchIntegrationLogs } from '../services/xmlService';
import type { IntegrationLog } from '../services/xmlService';

export function useLogs() {
  const [logs, setLogs] = useState<IntegrationLog[]>([]);

  const loadLogs = useCallback(async (tenantId?: string) => {
    try {
      const fetchedLogs = await fetchIntegrationLogs(tenantId || '');
      setLogs(fetchedLogs);
      return fetchedLogs;
    } catch (error) {
      console.warn('Erro ao carregar logs:', error);
      return [];
    }
  }, []);

  return {
    logs,
    setLogs,
    loadLogs,
  };
}
