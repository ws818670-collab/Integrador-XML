import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firestore } from '../firebase-config';
import type { UserPreferences } from '../types/preferences';
import { getCache, setCache } from '../utils/cache';

const CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutos

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  density: 'comfortable',
  logsDefaults: {
    statusFilter: 'all',
    modeloFilter: 'all',
    viewMode: 'executive',
  },
};

const getCacheKey = (uid: string) => `preferences:${uid}`;

export async function getUserPreferences(uid: string): Promise<UserPreferences> {
  const cached = getCache<UserPreferences>(getCacheKey(uid));
  if (cached) return mergePreferences(cached);

  const docRef = doc(firestore, 'users', uid, 'preferences', 'ui');
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) {
    setCache(getCacheKey(uid), DEFAULT_PREFERENCES, CACHE_TTL_MS);
    return DEFAULT_PREFERENCES;
  }

  const data = docSnap.data() as Partial<UserPreferences>;
  const merged = mergePreferences(data);
  setCache(getCacheKey(uid), merged, CACHE_TTL_MS);
  return merged;
}

export async function saveUserPreferences(uid: string, preferences: UserPreferences): Promise<void> {
  const docRef = doc(firestore, 'users', uid, 'preferences', 'ui');
  await setDoc(docRef, preferences, { merge: true });
  setCache(getCacheKey(uid), preferences, CACHE_TTL_MS);
}

export function mergePreferences(preferences?: Partial<UserPreferences>): UserPreferences {
  if (!preferences) return DEFAULT_PREFERENCES;
  return {
    theme: preferences.theme ?? DEFAULT_PREFERENCES.theme,
    density: preferences.density ?? DEFAULT_PREFERENCES.density,
    logsDefaults: {
      statusFilter: preferences.logsDefaults?.statusFilter ?? DEFAULT_PREFERENCES.logsDefaults.statusFilter,
      modeloFilter: preferences.logsDefaults?.modeloFilter ?? DEFAULT_PREFERENCES.logsDefaults.modeloFilter,
      viewMode: preferences.logsDefaults?.viewMode ?? DEFAULT_PREFERENCES.logsDefaults.viewMode,
    },
  };
}
