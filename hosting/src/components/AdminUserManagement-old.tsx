/**
 * Painel de Gestão de Usuários (Admin Only)
 * Arquivo: hosting/src/components/AdminUserManagement.tsx
 */

import { useState, useEffect } from 'react';
import {
  listAllUsers,
  listAllClients,
  createUser,
  linkClientToUser,
  unlinkClientFromUser,
  createClient,
  deleteUserProfile,
} from '../services/authService';
import type { UserProfile } from '../types/auth';
import '../styles/admin.css';

interface AdminUserManagementProps {
  onLogout: () => void;
  onNavigateToSystem: () => void;
}

interface Client {
  id: string;
  name: string;
  cnpj?: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function AdminUserManagement({ onLogout, onNavigateToSystem }: AdminUserManagementProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [draggedUser, setDraggedUser] = useState<string | null>(null);

  // Formulário de novo usuário
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    password: '',
    name: '',
    confirmPassword: '',
  });

  // Formulário de novo cliente
  const [newClientForm, setNewClientForm] = useState({
    name: '',
    cnpj: '',
    description: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [usersData, clientsData] = await Promise.all([
        listAllUsers(),
        listAllClients(),
      ]);
      setUsers(usersData);
      setClients(clientsData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao carregar dados';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newUserForm.password !== newUserForm.confirmPassword) {
      setError('As senhas não conferem');
      return;
    }

    try {
      await createUser(
        newUserForm.email,
        newUserForm.password,
        newUserForm.name,
        'user'
      );
      setSuccess(`Usuário ${newUserForm.name} criado com sucesso!`);
      setNewUserForm({ email: '', password: '', name: '', confirmPassword: '' });
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao criar usuário';
      setError(errorMessage);
    }
  };

  const handleCreateClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await createClient(
        newClientForm.name,
        newClientForm.cnpj || undefined,
        newClientForm.description || undefined
      );
      setSuccess(`Cliente ${newClientForm.name} criado com sucesso!`);
      setNewClientForm({ name: '', cnpj: '', description: '' });
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao criar cliente';
      setError(errorMessage);
    }
  };

  const handleLinkClient = async (userId: string, clientId: string) => {
    setError('');
    setSuccess('');
    try {
      await linkClientToUser(userId, clientId);
      setSuccess('Cliente vinculado com sucesso!');
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao vincular cliente';
      setError(errorMessage);
    }
  };

  const handleUnlinkClient = async (userId: string, clientId: string) => {
    setError('');
    setSuccess('');
    try {
      await unlinkClientFromUser(userId, clientId);
      setSuccess('Vínculo removido com sucesso!');
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao remover vínculo';
      setError(errorMessage);
    }
  };

  const handleDeleteUser = async (userId: string, userName: string) => {
    if (
      !confirm(
        `Tem certeza que deseja deletar o usuário "${userName}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setError('');
    setSuccess('');
    try {
      await deleteUserProfile(userId);
      setSuccess(`Usuário ${userName} deletado com sucesso!`);
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao deletar usuário';
      setError(errorMessage);
    }
  };

  if (isLoading) {
    return <div className="admin-loading">Carregando...</div>;
  }

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1>🔐 Gestão Centralizada</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={onNavigateToSystem} className="logout-btn" style={{ backgroundColor: '#10b981' }}>
            🏠 Inicio
          </button>
          <button onClick={onLogout} className="logout-btn">
            Sair
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <span>{error}</span>
          <button onClick={() => setError('')}>×</button>
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <span>✅</span>
          <span>{success}</span>
          <button onClick={() => setSuccess('')}>×</button>
        </div>
      )}

      <div className="admin-tabs">
        <button
          className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          👥 Usuários ({users.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'clients' ? 'active' : ''}`}
          onClick={() => setActiveTab('clients')}
        >
          🏢 Clientes ({clients.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'associacoes' ? 'active' : ''}`}
          onClick={() => setActiveTab('associacoes')}
        >
          🔗 Associações
        </button>
      </div>

      {activeTab === 'users' && (
        <div className="admin-section">
          <div className="section-header">
            <h2>Criar Novo Usuário</h2>
          </div>

          <form onSubmit={handleCreateUser} className="admin-form">
            <div className="form-row">
              <div className="form-group">
                <label>Nome Completo</label>
                <input
                  type="text"
                  value={newUserForm.name}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, name: e.target.value })
                  }
                  placeholder="João Silva"
                  required
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={newUserForm.email}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, email: e.target.value })
                  }
                  placeholder="joao@exemplo.com"
                  required
                  className="form-input"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Senha</label>
                <input
                  type="password"
                  value={newUserForm.password}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, password: e.target.value })
                  }
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label>Confirmar Senha</label>
                <input
                  type="password"
                  value={newUserForm.confirmPassword}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })
                  }
                  placeholder="Confirme a senha"
                  required
                  className="form-input"
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary">
              Criar Usuário
            </button>
          </form>

          <div className="section-header" style={{ marginTop: '30px' }}>
            <h2>Usuários Existentes</h2>
          </div>

          <div className="users-table">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Email</th>
                  <th>Clientes</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.uid}>
                    <td>
                      <strong>{user.name}</strong>
                      {user.role === 'admin' && (
                        <span className="badge badge-admin"> ADMIN</span>
                      )}
                    </td>
                    <td>{user.email}</td>
                    <td>
                      <div className="client-list">
                        {user.clientIds.length === 0 ? (
                          <span className="text-muted">Nenhum cliente</span>
                        ) : (
                          user.clientIds.map((clientId) => {
                            const client = clients.find((c) => c.id === clientId);
                            return (
                              <span key={clientId} className="client-badge">
                                {client?.name || 'Cliente desconhecido'}
                                <button
                                  type="button"
                                  className="unlink-btn"
                                  onClick={() =>
                                    handleUnlinkClient(user.uid, clientId)
                                  }
                                  title="Remover vínculo"
                                >
                                  ×
                                </button>
                              </span>
                            );
                          })
                        )}
                      </div>
                    </td>
                    <td className="actions-cell">
                      {user.role !== 'admin' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => setSelectedUserForClient(user.uid)}
                          >
                            + Cliente
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => handleDeleteUser(user.uid, user.name)}
                          >
                            Deletar
                          </button>
                        </>
                      )}
                      {user.role === 'admin' && (
                        <span className="text-muted">Sem ações</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedUserForClient && (
            <div className="modal-overlay" onClick={() => setSelectedUserForClient(null)}>
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>Vincular Cliente</h3>
                  <button
                    className="modal-close"
                    onClick={() => setSelectedUserForClient(null)}
                  >
                    ×
                  </button>
                </div>
                <div className="modal-body">
                  <div className="clients-grid">
                    {clients.map((client) => {
                      const user = users.find((u) => u.uid === selectedUserForClient);
                      const isLinked = user?.clientIds.includes(client.id);

                      return (
                        <button
                          key={client.id}
                          className={`client-card ${isLinked ? 'linked' : ''}`}
                          onClick={() => {
                            if (!isLinked) {
                              handleLinkClient(selectedUserForClient, client.id);
                            }
                          }}
                          disabled={isLinked}
                        >
                          <div className="client-card-name">{client.name}</div>
                          {client.cnpj && (
                            <div className="client-card-cnpj">{client.cnpj}</div>
                          )}
                          {isLinked && (
                            <div className="client-card-linked">✓ Vinculado</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'clients' && (
        <div className="admin-section">
          <div className="section-header">
            <h2>Criar Novo Cliente</h2>
          </div>

          <form onSubmit={handleCreateClient} className="admin-form">
            <div className="form-row">
              <div className="form-group">
                <label>Nome da Empresa</label>
                <input
                  type="text"
                  value={newClientForm.name}
                  onChange={(e) =>
                    setNewClientForm({ ...newClientForm, name: e.target.value })
                  }
                  placeholder="Empresa LTDA"
                  required
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label>CNPJ (opcional)</label>
                <input
                  type="text"
                  value={newClientForm.cnpj}
                  onChange={(e) =>
                    setNewClientForm({ ...newClientForm, cnpj: e.target.value })
                  }
                  placeholder="00.000.000/0000-00"
                  className="form-input"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Descrição (opcional)</label>
              <textarea
                value={newClientForm.description}
                onChange={(e) =>
                  setNewClientForm({ ...newClientForm, description: e.target.value })
                }
                placeholder="Descrição do cliente..."
                rows={3}
                className="form-input"
              />
            </div>

            <button type="submit" className="btn btn-primary">
              Criar Cliente
            </button>
          </form>

          <div className="section-header" style={{ marginTop: '30px' }}>
            <h2>Clientes Existentes</h2>
          </div>

          <div className="clients-grid-view">
            {clients.map((client) => {
              const linkedUsers = users.filter((u) =>
                u.clientIds.includes(client.id)
              );

              return (
                <div key={client.id} className="client-info-card">
                  <h3>{client.name}</h3>
                  {client.cnpj && <p className="cnpj">CNPJ: {client.cnpj}</p>}
                  {client.description && <p className="description">{client.description}</p>}
                  <div className="linked-users">
                    <strong>Usuários vinculados:</strong>
                    {linkedUsers.length === 0 ? (
                      <p className="text-muted">Nenhum usuário</p>
                    ) : (
                      <ul>
                        {linkedUsers.map((user) => (
                          <li key={user.uid}>{user.name}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'associacoes' && (
        <div className="admin-section">
          <div className="section-header">
            <h2>🔗 Associar Usuários a Clientes (Drag & Drop)</h2>
            <p style={{ color: '#666', fontSize: '13px', marginTop: '4px' }}>
              Arraste usuários para os clientes para vincular. Arraste para fora para desvincular.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginTop: '20px' }}>
            {/* Coluna de Usuários */}
            <div>
              <h3 style={{ marginBottom: '12px' }}>👤 Usuários Disponíveis</h3>
              <div
                style={{
                  border: '2px dashed #cbd5e1',
                  borderRadius: '8px',
                  padding: '12px',
                  minHeight: '300px',
                  backgroundColor: '#f8fafc',
                }}
              >
                {users.filter((u) => u.role !== 'admin').length === 0 ? (
                  <p style={{ color: '#94a3b8', textAlign: 'center', marginTop: '100px' }}>
                    Nenhum usuário disponível
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {users
                      .filter((u) => u.role !== 'admin')
                      .map((user) => (
                        <div
                          key={user.uid}
                          draggable
                          onDragStart={(e) => {
                            setDraggedUser(user.uid);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => setDraggedUser(null)}
                          style={{
                            padding: '12px',
                            backgroundColor: draggedUser === user.uid ? '#bfdbfe' : 'white',
                            border: '1px solid #e2e8f0',
                            borderRadius: '6px',
                            cursor: 'grab',
                            opacity: draggedUser === user.uid ? 0.6 : 1,
                            transition: 'all 0.2s',
                            userSelect: 'none',
                          }}
                        >
                          <div style={{ fontWeight: '500', color: '#1e293b' }}>
                            {user.name}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {user.email}
                          </div>
                          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                            Vinculado: {user.clientIds.length} cliente(s)
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Coluna de Clientes */}
            <div>
              <h3 style={{ marginBottom: '12px' }}>🏢 Clientes</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {clients.length === 0 ? (
                  <p style={{ color: '#94a3b8', textAlign: 'center', padding: '40px 12px' }}>
                    Nenhum cliente criado
                  </p>
                ) : (
                  clients.map((client) => {
                    const linkedUsers = users.filter((u) => u.clientIds.includes(client.id));
                    return (
                      <div
                        key={client.id}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={async (e) => {
                          e.preventDefault();
                          if (draggedUser) {
                            try {
                              await linkClientToUser(draggedUser, client.id);
                              setSuccess(`Usuário vinculado a ${client.name}`);
                              await loadData();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Erro ao vincular'
                              );
                            }
                            setDraggedUser(null);
                          }
                        }}
                        style={{
                          border: draggedUser ? '2px solid #3b82f6' : '2px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '12px',
                          backgroundColor: draggedUser ? '#eff6ff' : '#f8fafc',
                          transition: 'all 0.2s',
                          minHeight: '120px',
                        }}
                      >
                        <div style={{ fontWeight: '600', color: '#1e293b', marginBottom: '8px' }}>
                          {client.name}
                        </div>
                        {client.cnpj && (
                          <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>
                            CNPJ: {client.cnpj}
                          </div>
                        )}
                        <div style={{ fontSize: '13px', fontWeight: '500', color: '#475569', marginBottom: '8px' }}>
                          Usuários: {linkedUsers.length}
                        </div>
                        {linkedUsers.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {linkedUsers.map((user) => (
                              <div
                                key={user.uid}
                                style={{
                                  backgroundColor: '#dbeafe',
                                  padding: '6px 8px',
                                  borderRadius: '4px',
                                  fontSize: '12px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                }}
                              >
                                <span>{user.name}</span>
                                <button
                                  onClick={() =>
                                    handleUnlinkClient(user.uid, client.id)
                                  }
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#ef5350',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                    padding: '0 4px',
                                  }}
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
