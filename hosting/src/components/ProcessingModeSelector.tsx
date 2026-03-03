import React from 'react';

interface ProcessingModeSelectorProps {
  mode: 'manual' | 'automatic';
  onModeChange: (mode: 'manual' | 'automatic') => void;
  automaticInterval: number;
  onIntervalChange: (interval: number) => void;
  disabled?: boolean;
}

export function ProcessingModeSelector({
  mode,
  onModeChange,
  automaticInterval,
  onIntervalChange,
  disabled = false
}: ProcessingModeSelectorProps) {
  return (
    <div className="card" style={{ marginBottom: '20px' }}>
      <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '12px', color: '#1e293b' }}>
        ⚙️ Modo de Processamento
      </h3>
      
      <div style={{ display: 'flex', gap: '12px' }}>
        <button
          onClick={() => onModeChange('manual')}
          disabled={disabled}
          style={{
            flex: 1,
            padding: '12px 16px',
            borderRadius: '8px',
            border: mode === 'manual' ? '2px solid #2563eb' : '2px solid #e2e8f0',
            background: mode === 'manual' ? '#eff6ff' : 'white',
            color: mode === 'manual' ? '#1e40af' : '#64748b',
            cursor: disabled ? 'not-allowed' : 'pointer',
            fontWeight: mode === 'manual' ? '600' : '500',
            fontSize: '14px',
            transition: 'all 0.2s',
            opacity: disabled ? 0.5 : 1
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '20px' }}>👆</span>
            <span>Manual</span>
          </div>
        </button>

        <button
          onClick={() => onModeChange('automatic')}
          disabled={disabled}
          style={{
            flex: 1,
            padding: '12px 16px',
            borderRadius: '8px',
            border: mode === 'automatic' ? '2px solid #2563eb' : '2px solid #e2e8f0',
            background: mode === 'automatic' ? '#eff6ff' : 'white',
            color: mode === 'automatic' ? '#1e40af' : '#64748b',
            cursor: disabled ? 'not-allowed' : 'pointer',
            fontWeight: mode === 'automatic' ? '600' : '500',
            fontSize: '14px',
            transition: 'all 0.2s',
            opacity: disabled ? 0.5 : 1
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '20px' }}>⏰</span>
            <span>Automático</span>
          </div>
        </button>
      </div>

      {mode === 'automatic' && (
        <div style={{ marginTop: '12px' }}>
          <label htmlFor="interval" style={{ 
            display: 'block', 
            fontSize: '13px', 
            fontWeight: '600', 
            color: '#1e293b',
            marginBottom: '6px'
          }}>
            ⏱️ Intervalo
          </label>
          <select
            id="interval"
            value={automaticInterval}
            onChange={(e) => onIntervalChange(Number(e.target.value))}
            disabled={disabled}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
              backgroundColor: 'white',
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1
            }}
          >
            <option value={15}>15 minutos</option>
            <option value={30}>30 minutos</option>
            <option value={60}>1 hora</option>
            <option value={120}>2 horas</option>
            <option value={240}>4 horas</option>
          </select>
        </div>
      )}
    </div>
  );
}
