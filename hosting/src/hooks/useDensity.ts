import { useEffect } from 'react';
import type { DensityPreference } from '../types/preferences';

/**
 * Hook para aplicar densidade ao documento
 * DESABILITADO: Densidade fixada como "comfortable"
 */
export function useDensity(_density: DensityPreference) {
  // Densidade fixada como comfortable - sem alternância
  useEffect(() => {
    // Nunca aplicar densidade compacta
    const root = document.documentElement;
    root.classList.remove('density-compact');
  }, []);
}
