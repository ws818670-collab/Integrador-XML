import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';

export type PeriodOption = '1m' | '3m' | '6m' | '12m' | 'custom';
export type PresetPeriod = '1m' | '3m' | '6m' | '12m';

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

export function buildMonthKeys(period: PresetPeriod): string[] {
  const count = { '1m': 1, '3m': 3, '6m': 6, '12m': 12 }[period];
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

// Retorna todos os meses YYYY-MM entre from e to (inclusive), limitado a 12 itens.
// Aceita YYYY-MM ou YYYY-MM-DD — extrai apenas a parte do mês.
export function buildMonthKeysRange(from: string, to: string): string[] {
  const [fy, fm] = from.slice(0, 7).split('-').map(Number);
  const [ty, tm] = to.slice(0, 7).split('-').map(Number);
  const keys: string[] = [];
  let y = fy;
  let m = fm;
  while ((y < ty || (y === ty && m <= tm)) && keys.length < 12) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return keys;
}

export async function fetchConsumptionStats(months: string[]): Promise<ConsumptionStatItem[]> {
  const fn = httpsCallable<{ months: string[] }, GetConsumptionStatsResponse>(
    functions,
    'getConsumptionStats'
  );
  const result = await fn({ months });
  return result.data.stats;
}
