type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function getCache<T>(key: string): T | null {
  const now = Date.now();
  const memoryEntry = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (memoryEntry && memoryEntry.expiresAt > now) {
    return memoryEntry.value;
  }

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (parsed.expiresAt > now) {
      memoryCache.set(key, parsed as CacheEntry<unknown>);
      return parsed.value;
    }
    localStorage.removeItem(key);
  } catch {
    return null;
  }

  return null;
}

export function setCache<T>(key: string, value: T, ttlMs: number): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };

  memoryCache.set(key, entry as CacheEntry<unknown>);

  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Falha silenciosa (storage cheio ou bloqueado)
  }
}

export function clearCache(key: string): void {
  memoryCache.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // noop
  }
}
