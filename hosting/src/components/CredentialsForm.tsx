import React, { useState } from 'react';

interface CredentialsFormProps {
  onValidate: (credentials: {
    clientId: string;
    clientSecret: string;
    environment: 'sandbox' | 'production';
  }) => void;
  onDeleteCredentials?: (payload: {
    clientId: string;
    environment: 'sandbox' | 'production';
  }) => Promise<void> | void;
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
  isDeleting?: boolean;
}

export function CredentialsForm({ onValidate, onDeleteCredentials, onEnvironmentChange, initialCredentials, isSavedSuccessfully, currentEnv, isSaved, savedAt, isValidating = false, isDeleting = false }: CredentialsFormProps) {
  const [clientId, setClientId] = useState(initialCredentials?.clientId || '');
  const [clientSecret, setClientSecret] = useState(''); // Sempre vazio - nunca vem do backend
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>(initialCredentials?.environment || 'sandbox');
  const [showSecret, setShowSecret] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  React.useEffect(() => {
    if (!initialCredentials) {
      setClientId('');
      setClientSecret('');
      return;
    }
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

  React.useEffect(() => {
    if (!currentEnv) return;
    setEnvironment(currentEnv);
  }, [currentEnv]);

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

  const handleDelete = async () => {
    if (!onDeleteCredentials) return;
    if (!clientId) {
      alert('Informe/seleciona um Client ID para excluir as credenciais.');
      return;
    }

    const confirmed = window.confirm(
      `Tem certeza que deseja excluir as credenciais do ambiente ${environment.toUpperCase()}?\n\nEssa acao remove o Secret Manager e o registro no Firestore.`
    );

    if (!confirmed) return;

    await onDeleteCredentials({ clientId, environment });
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
      
      <form onSubmit={handleSubmit} autoComplete="off">
        <div className="form-group">
          <label htmlFor="clientId">Client ID</label>
          <input
            id="clientId"
            name="avalara-client-id"
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Sua chave de cliente"
            autoComplete="off"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="clientSecret">Client Secret</label>
          <div className="password-input">
            <input
              id="clientSecret"
              name="avalara-client-secret"
              type={showSecret ? 'text' : 'password'}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="Sua chave secreta"
              autoComplete="new-password"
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
          disabled={isValidating || isDeleting || !clientId || !clientSecret}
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

        <button
          type="button"
          onClick={handleDelete}
          style={{
            width: '100%',
            marginTop: '10px',
            padding: '10px 12px',
            borderRadius: '8px',
            border: '1px solid #fca5a5',
            backgroundColor: isDeleting ? '#fecaca' : '#fee2e2',
            color: '#991b1b',
            fontWeight: 600,
            cursor: isDeleting ? 'not-allowed' : 'pointer',
            opacity: isDeleting ? 0.75 : 1,
          }}
          disabled={isValidating || isDeleting || !clientId || !onDeleteCredentials}
        >
          {isDeleting ? '🗑️ Excluindo credenciais...' : '🗑️ Excluir credenciais deste ambiente'}
        </button>
      </form>
    </div>
  );
}
