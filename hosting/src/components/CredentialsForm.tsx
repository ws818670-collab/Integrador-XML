import React, { useState, useEffect } from 'react';

interface CredentialsFormProps {
  onSave: (credentials: {
    clientId: string;
    clientSecret: string;
    environment: 'sandbox' | 'production';
  }) => void;
  onDeleteCredentials?: (environment: 'sandbox' | 'production') => void;
  onEnvironmentChange?: (environment: 'sandbox' | 'production') => void;
  initialCredentials?: {
    clientId: string;
    environment: 'sandbox' | 'production';
    hasSecret?: boolean;
  } | null;
  isSaving?: boolean;
  isDeleting?: boolean;
}

export function CredentialsForm({
  onSave,
  onDeleteCredentials,
  onEnvironmentChange,
  initialCredentials,
  isSaving = false,
  isDeleting = false,
}: CredentialsFormProps) {
  const [activeTab, setActiveTab] = useState<'sandbox' | 'production'>(
    initialCredentials?.environment ?? 'sandbox'
  );
  const [clientId, setClientId] = useState(initialCredentials?.clientId || '');
  const [clientSecret, setClientSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);

  useEffect(() => {
    if (!initialCredentials) {
      setClientId('');
      setClientSecret('');
      return;
    }
    setClientId(initialCredentials.clientId);
    setActiveTab(initialCredentials.environment);
  }, [initialCredentials]);

  useEffect(() => {
    localStorage.setItem('selectedEnvironment', activeTab);
  }, [activeTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ clientId, clientSecret, environment: activeTab });
  };

  const handleDelete = () => {
    onDeleteCredentials?.(activeTab);
  };

  const hasExistingSecret = initialCredentials?.hasSecret && !clientSecret;

  return (
    <div className="card credentials-form">
      <h2>🔐 Credenciais Avalara</h2>
      <p style={{ color: 'var(--color-foreground-muted)', fontSize: '14px', marginBottom: '16px' }}>
        Configure e salve as credenciais do cliente para acesso à plataforma Tax Compliance
      </p>

      {/* Abas de ambiente */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', marginBottom: '16px' }}>
        {(['sandbox', 'production'] as const).map((env) => (
          <button
            key={env}
            type="button"
            onClick={() => { setActiveTab(env); onEnvironmentChange?.(env); }}
            style={{
              padding: '8px 16px',
              border: 'none',
              background: 'none',
              borderBottom: activeTab === env ? '2px solid var(--color-primary)' : '2px solid transparent',
              color: activeTab === env ? 'var(--color-foreground)' : 'var(--color-foreground-muted)',
              cursor: 'pointer',
              fontWeight: activeTab === env ? 600 : 400,
              fontSize: '14px',
            }}
          >
            {env === 'sandbox' ? 'Sandbox' : 'Produção'}
          </button>
        ))}
      </div>

      {activeTab === 'production' && (
        <div style={{
          marginBottom: '12px',
          padding: '8px 12px',
          background: 'var(--color-background-raised)',
          border: '1px solid var(--color-border)',
          borderRadius: '6px',
          fontSize: '12px',
          color: 'var(--color-foreground-muted)',
        }}>
          ⚠️ Este ambiente envia dados reais para a Tax Compliance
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
              placeholder={hasExistingSecret ? '••••••••' : 'Sua chave secreta'}
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowSecret(!showSecret)}
              className="toggle-visibility"
            >
              {showSecret ? '👁️' : '👁️‍🗨️'}
            </button>
          </div>
          {hasExistingSecret && (
            <small style={{ color: 'var(--color-foreground-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
              Secret configurado — preencha apenas para alterar
            </small>
          )}
        </div>

        <button
          type="submit"
          style={{
            width: '100%',
            padding: '10px 12px',
            background: 'var(--color-primary)',
            color: 'var(--color-primary-foreground)',
            border: 'none',
            borderRadius: '8px',
            fontWeight: 600,
            fontSize: '14px',
            cursor: isSaving || isDeleting || !clientId || (!clientSecret && !hasExistingSecret) ? 'not-allowed' : 'pointer',
            opacity: isSaving || isDeleting || !clientId || (!clientSecret && !hasExistingSecret) ? 0.6 : 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
          disabled={isSaving || isDeleting || !clientId || (!clientSecret && !hasExistingSecret)}
        >
          {isSaving ? (
            <>
              <span style={{
                display: 'inline-block',
                width: '14px',
                height: '14px',
                border: '2px solid currentColor',
                borderTop: '2px solid transparent',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
              }} />
              <span>Salvando...</span>
            </>
          ) : (
            <>💾 Salvar Credenciais</>
          )}
        </button>

        {onDeleteCredentials && (
          <button
            type="button"
            onClick={handleDelete}
            style={{
              width: '100%',
              marginTop: '10px',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid var(--color-status-rejected)',
              backgroundColor: 'transparent',
              color: 'var(--color-status-rejected)',
              fontWeight: 600,
              cursor: isSaving || isDeleting || !clientId ? 'not-allowed' : 'pointer',
              opacity: isSaving || isDeleting || !clientId ? 0.6 : 1,
            }}
            disabled={isSaving || isDeleting || !clientId}
          >
            {isDeleting ? '🗑️ Excluindo credenciais...' : '🗑️ Excluir credenciais deste ambiente'}
          </button>
        )}
      </form>
    </div>
  );
}
