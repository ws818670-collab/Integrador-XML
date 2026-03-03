import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth } from '../context';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { createNewTenant } from '../services/authService';

/**
 * AdminPage: Painel administrativo
 * Deep link: /admin
 * Requer role de admin
 * Navegação via React Router
 */
export function AdminPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isLoadingClients, setIsLoadingClients] = useState(true);
  
  // Estado para formulário de criar tenant
  const [showCreateTenantForm, setShowCreateTenantForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    cnpj: '',
    description: '',
  });
  const [isCreatingTenant, setIsCreatingTenant] = useState(false);
  const [tenantMessage, setTenantMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Simulação de carregamento (em produção viria do Firestore)
  useEffect(() => {
    const timer1 = setTimeout(() => setIsLoadingUsers(false), 1000);
    const timer2 = setTimeout(() => setIsLoadingClients(false), 1500);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  // Proteger acesso
  if (userProfile?.role !== 'admin') {
    return (
      <div style={{ padding: '20px', color: '#d32f2f' }}>
        <h1>❌ Acesso Negado</h1>
        <p>Apenas administradores podem acessar este painel.</p>
        <button onClick={() => navigate('/')}>Voltar</button>
      </div>
    );
  }

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingTenant(true);
    setTenantMessage(null);

    try {
      const result = await createNewTenant({
        name: formData.name,
        cnpj: formData.cnpj || undefined,
        description: formData.description || undefined,
        enabledModels: ['55', '57'],
      });

      setTenantMessage({
        type: 'success',
        text: `✅ ${result.message}`,
      });

      // Limpar formulário
      setFormData({
        name: '',
        cnpj: '',
        description: '',
      });
      setShowCreateTenantForm(false);

      // Fechar mensagem após 3 segundos
      setTimeout(() => {
        setTenantMessage(null);
      }, 3000);
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Erro desconhecido';
      setTenantMessage({
        type: 'error',
        text: `❌ ${errorText}`,
      });
    } finally {
      setIsCreatingTenant(false);
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>⚙️ Área Administrativa</h1>
      <p style={{ color: '#666', marginBottom: '30px' }}>
        Gestão de usuários, clientes e modelos fiscais
      </p>

      {/* Mensagem de sucesso/erro */}
      {tenantMessage && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '6px',
            marginBottom: '20px',
            background: tenantMessage.type === 'success' ? '#c8e6c9' : '#ffcdd2',
            color: tenantMessage.type === 'success' ? '#2e7d32' : '#c62828',
            border: `1px solid ${tenantMessage.type === 'success' ? '#81c784' : '#ef5350'}`,
          }}
        >
          {tenantMessage.text}
        </div>
      )}
      
      {/* Seção de Criar Tenant */}
      <div style={{ marginBottom: '40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
          <h2 style={{ fontSize: '18px', margin: 0 }}>🏢 Criar Novo Tenant</h2>
          {!showCreateTenantForm && (
            <button
              onClick={() => setShowCreateTenantForm(true)}
              style={{
                padding: '8px 16px',
                background: '#4169E1',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              + Novo Tenant
            </button>
          )}
        </div>

        {showCreateTenantForm && (
          <div
            style={{
              background: '#f5f5f5',
              border: '1px solid #e0e0e0',
              borderRadius: '8px',
              padding: '20px',
            }}
          >
            <form onSubmit={handleCreateTenant}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  Nome da Empresa (obrigatório)*
                </label>
                <input
                  type="text"
                  placeholder="Ex: Acme Inc."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                  }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  CNPJ (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: 12.345.678/0001-90"
                  value={formData.cnpj}
                  onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                  }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  Descrição (opcional)
                </label>
                <textarea
                  placeholder="Descrição adicional do tenant..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    minHeight: '80px',
                    fontFamily: 'system-ui',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="submit"
                  disabled={isCreatingTenant || !formData.name}
                  style={{
                    padding: '10px 20px',
                    background: isCreatingTenant ? '#ccc' : '#4CAF50',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: isCreatingTenant ? 'not-allowed' : 'pointer',
                    opacity: isCreatingTenant ? 0.6 : 1,
                  }}
                >
                  {isCreatingTenant ? '⏳ Criando...' : '✅ Criar Cliente'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateTenantForm(false);
                    setFormData({ name: '', cnpj: '', description: '' });
                  }}
                  style={{
                    padding: '10px 20px',
                    background: '#999',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
      
      {/* Seção de Usuários */}
      <div style={{ marginBottom: '40px' }}>
        <h2 style={{ fontSize: '18px', marginBottom: '15px' }}>👥 Usuários</h2>
        {isLoadingUsers ? (
          <SkeletonLoader type="list" count={5} />
        ) : (
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px' }}>
            <p style={{ color: '#999', textAlign: 'center' }}>
              Nenhum usuário cadastrado
            </p>
          </div>
        )}
      </div>

      {/* Seção de Clientes */}
      <div style={{ marginBottom: '40px' }}>
        <h2 style={{ fontSize: '18px', marginBottom: '15px' }}>🏢 Clientes</h2>
        {isLoadingClients ? (
          <SkeletonLoader type="list" count={5} />
        ) : (
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px' }}>
            <p style={{ color: '#999', textAlign: 'center' }}>
              Nenhum cliente cadastrado
            </p>
          </div>
        )}
      </div>
      
      <div style={{ marginTop: '30px' }}>
        <button 
          onClick={() => navigate('/')} 
          style={{ 
            padding: '10px 20px',
            background: '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          ← Voltar para Operacional
        </button>
      </div>
    </div>
  );
}
