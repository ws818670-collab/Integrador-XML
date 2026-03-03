import React from 'react';
import { usePreferences } from '../context/useAppHooks';
import type { DensityPreference } from '../types/preferences';
import './DensityToggle.css';

/**
 * DensityToggle: Toggle entre densidades comfortable e compact
 */
export function DensityToggle() {
  const { preferences, setDensity } = usePreferences();

  const handleDensityChange = (newDensity: DensityPreference) => {
    setDensity(newDensity);
  };

  const densityIcons: Record<DensityPreference, string> = {
    comfortable: '📏',
    compact: '📐',
  };

  const densityLabels: Record<DensityPreference, string> = {
    comfortable: 'Confortável',
    compact: 'Compacto',
  };

  return (
    <div className="density-toggle">
      <span className="density-toggle-label">Densidade:</span>
      <div className="density-toggle-buttons">
        {(['comfortable', 'compact'] as DensityPreference[]).map((density) => (
          <button
            key={density}
            className={`density-toggle-btn ${preferences.density === density ? 'active' : ''}`}
            onClick={() => handleDensityChange(density)}
            title={`Densidade ${densityLabels[density]}`}
            aria-label={`Mudar para densidade ${densityLabels[density]}`}
          >
            <span className="density-icon">{densityIcons[density]}</span>
            <span className="density-label">{densityLabels[density]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
