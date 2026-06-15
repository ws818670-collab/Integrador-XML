import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';

export type PeriodOption = '1m' | '3m' | '6m' | '12m';

export interface ConsumptionStatItem {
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

interface GetConsumptionStatsResponse {
  stats: ConsumptionStatItem[];
  monthsQueried: string[];
}

export function buildMonthKeys(period: PeriodOption): string[] {
  const count = { '1m': 1, '3m': 3, '6m': 6, '12m': 12 }[period];
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

export async function fetchConsumptionStats(months: string[]): Promise<ConsumptionStatItem[]> {
  const fn = httpsCallable<{ months: string[] }, GetConsumptionStatsResponse>(
    functions,
    'getConsumptionStats'
  );
  const result = await fn({ months });
  return result.data.stats;
}
