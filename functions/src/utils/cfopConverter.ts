const CFOP_SAIDA_PARA_ENTRADA: Readonly<Record<string, string>> = {
  // Internos (5xxx → 2xxx)
  '5351': '2351',
  '5352': '2352',
  '5353': '2353',
  '5354': '2354',
  '5355': '2355',
  '5356': '2356',
  // Interestaduais (6xxx → 2xxx)
  '6351': '2351',
  '6352': '2352',
  '6353': '2353',
  '6354': '2354',
  '6355': '2355',
  '6356': '2356',
  // Especiais CT-e (69xx → 29xx)
  '6932': '2932',
} as const;

export function converterCfop(cfopSaida: string): string | null {
  return CFOP_SAIDA_PARA_ENTRADA[cfopSaida] ?? null;
}
