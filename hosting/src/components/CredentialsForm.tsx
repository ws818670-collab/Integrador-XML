import React, { useState } from 'react';

interface CredentialsFormProps {
  onValidate: (credentials: {
    clientId: string;
    clientSecret: string;
    environment: 'sandbox' | 'production';
  }) => void;
  onEnvironmentChange?: (environment: 'sandbox' | 'production') => void;
  initialCredentials?: {
    clientId: string;
    environment: 'sandbox' | 'production';
    hasSecret?: boolean;
  } | null;
  isSavedSuccessfully?: boolean;
  currentEnv?: 'sandbox' | 'production';
  isSaved?: boolean;
  savedAt?: Date;
  isValidating?: boolean;
}

export function CredentialsForm({ onValidate, onEnvironmentChange, initialCredentials, isSavedSuccessfully, isSaved, savedAt, isValidating = false }: CredentialsFormProps) {
  const [clientId, setClientId] = useState(initialCredentials?.clientId || '');
  const [clientSecret, setClientSecret] = useState(''); // Sempre vazio - nunca vem do backend
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>(initialCredentials?.environment || 'sandbox');
  const [showSecret, setShowSecret] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  React.useEffect(() => {
    if (!initialCredentials) return;
    setClientId(initialCredentials.clientId);
    // clientSecret NUNCA vem do backend - sempre vazio
    setEnvironment(initialCredentials.environment);
  }, [initialCredentials]);

  React.useEffect(() => {
    if (!isValidating) {
      // Mostrar feedback por 3 segundos após salvar
      if (isSavedSuccessfully === true && !saveFeedback) {
        setSaveFeedback({ type: 'success', message: '✅ Credenciais salvas com sucesso!' });
        const timer = setTimeout(() => setSaveFeedback(null), 3000);
        return () => clearTimeout(timer);
      }
    }
  }, [isValidating, isSavedSuccessfully]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!clientId || !clientSecret) {
      alert('Por favor, preencha todas as credenciais');
      return;
    }

    // Salvar credenciais (um só passo)
    setSaveFeedback(null);
    onValidate({ clientId, clientSecret, environment });
  };

  return (
    <div className="card credentials-form">
      <h2>🔐 Credenciais Avalara</h2>
      <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '16px' }}>
        Configure e salve as credenciais do cliente para acesso à plataforma Tax Compliance
      </p>

      {isSaved && savedAt && (
        <div style={{ 
          marginBottom: '12px', 
          padding: '10px 12px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #86efac',
          borderRadius: '6px',
          fontSize: '13px', 
          color: '#16a34a',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <span>💾</span>
          <span>
            <strong>Salvo no banco de dados</strong>
            <br />
            <small style={{ opacity: 0.8 }}>
              Atualizado em {new Date(savedAt).toLocaleDateString('pt-BR')} às {new Date(savedAt).toLocaleTimeString('pt-BR')}
            </small>
          </span>
        </div>
      )}

      {saveFeedback && (
        <div style={{ 
          marginBottom: '12px', 
          fontSize: '13px', 
          padding: '10px 12px',
          borderRadius: '6px',
          color: saveFeedback.type === 'success' ? '#16a34a' : '#dc2626',
          backgroundColor: saveFeedback.type === 'success' ? '#ecfdf5' : '#fee2e2',
          border: `1px solid ${saveFeedback.type === 'success' ? '#86efac' : '#fca5a5'}`
        }}>
          {saveFeedback.message}
        </div>
      )}

      {typeof isSavedSuccessfully === 'boolean' && !saveFeedback && (
        <div style={{ marginBottom: '12px', fontSize: '13px', color: isSavedSuccessfully ? '#16a34a' : '#b45309' }}>
          {isSavedSuccessfully ? '✅ Credenciais salvas' : '⚠️ Credenciais não salvas'}
        </div>
      )}
      
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="clientId">Client ID</label>
          <input
            id="clientId"
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Sua chave de cliente"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="clientSecret">Client Secret</label>
          <div className="password-input">
            <input
              id="clientSecret"
              type={showSecret ? 'text' : 'password'}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Sua chave secreta"
              required
            />
            <button
              type="button"
              onClick={() => setShowSecret(!showSecret)}
              className="toggle-visibility"
            >
              {showSecret ? '👁️' : '👁️‍🗨️'}
            </button>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="environment">Ambiente de Execução</label>
          <select
            id="environment"
            value={environment}
            onChange={(e) => {
              const nextEnv = e.target.value as 'sandbox' | 'production';
              if (nextEnv === 'production' && environment !== 'production') {
                const confirmed = window.confirm('Você está prestes a trocar para PRODUÇÃO. Deseja continuar?');
                if (!confirmed) return;
              }
              setEnvironment(nextEnv);
              if (onEnvironmentChange) {
                onEnvironmentChange(nextEnv);
              }
            }}
          >
            <option value="sandbox">🧪 Sandbox</option>
            <option value="production">🚀 Produção</option>
          </select>
          <small style={{ color: '#64748b', fontSize: '12px', marginTop: '4px', display: 'block' }}>
            {environment === 'sandbox' 
              ? 'Use este ambiente para testes' 
              : '⚠️ Este ambiente envia dados reais para a Tax Compliance'}
          </small>
        </div>

        <button
          type="submit"
          className="btn btn-success"
          style={{ 
            width: '100%',
            opacity: isValidating ? 0.6 : 1,
            pointerEvents: isValidating ? 'none' : 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
          disabled={isValidating || !clientId || !clientSecret}
        >
          {isValidating ? (
            <>
              <span style={{
                display: 'inline-block',
                width: '14px',
                height: '14px',
                border: '2px solid #ffffff',
                borderTop: '2px solid #10b981',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite'
              }} />
              <span>Validando e salvando...</span>
            </>
          ) : (
            <>✅ Validar e Salvar</>
          )}
        </button>
      </form>
    </div>
  );
}
