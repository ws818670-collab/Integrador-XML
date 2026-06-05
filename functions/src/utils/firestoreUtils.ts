/**
 * Remove recursivamente todos os campos undefined de um objeto,
 * prevenindo erros de serialização do Firestore.
 */
export function removeUndefinedRecursive(value: any): any {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => removeUndefinedRecursive(item))
      .filter((item) => item !== undefined);
  }

  if (typeof value === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      const normalized = removeUndefinedRecursive(nestedValue);
      if (normalized !== undefined) {
        cleaned[key] = normalized;
      }
    }
    return cleaned;
  }

  return value;
}
