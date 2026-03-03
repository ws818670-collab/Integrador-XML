/**
 * Painel de Gestão Centralizada (Modal) - Refatorado
 * Arquivo: hosting/src/components/AdminPanel.tsx
 * Integrado como modal ao sistema principal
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
import '../styles/admin-panel.css';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Client {
  id: string;
  name: string;
  cnpj?: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function AdminPanel({ isOpen, onClose }: AdminPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  // Carregar dados
  useEffect(() => {
    if (!isOpen) return;
    loadData();
  }, [isOpen]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [loadedUsers, loadedClients] = await Promise.all([
        listAllUsers(),
        listAllClients(),
      ]);
      setUsers(loadedUsers);
      setClients(loadedClients);
      setError('');
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      setError('Erro ao carregar usuários e clientes');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.email || !newUserForm.password || !newUserForm.name) {
      setError('Preencha todos os campos obrigatórios');
      return;
    }
    if (newUserForm.password !== newUserForm.confirmPassword) {
      setError('Senhas não conferem');
      return;
    }

    try {
      await createUser(newUserForm.email, newUserForm.password, newUserForm.name, 'user');
      setSuccess('✅ Usuário criado com sucesso!');
      setNewUserForm({ email: '', password: '', name: '', confirmPassword: '' });
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao criar usuário');
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientForm.name) {
      setError('Nome da empresa é obrigatório');
      return;
    }

    try {
      await createClient(newClientForm.name, newClientForm.cnpj, newClientForm.description);
      setSuccess('✅ Cliente criado com sucesso!');
      setNewClientForm({ name: '', cnpj: '', description: '' });
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao criar cliente');
    }
  };

  const handleLinkClient = async (userId: string, clientId: string) => {
    try {
      await linkClientToUser(userId, clientId);
      await loadData();
      setSuccess('✅ Usuário vinculado ao cliente!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao vincular');
    }
  };

  const handleUnlinkClient = async (userId: string, clientId: string) => {
    try {
      await unlinkClientFromUser(userId, clientId);
      await loadData();
      setSuccess('✅ Vínculo removido!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao desvincular');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Tem certeza que deseja deletar este usuário?')) return;
    try {
      await deleteUserProfile(userId);
      await loadData();
      setSuccess('✅ Usuário deletado!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao deletar usuário');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="admin-panel-overlay" onClick={onClose}>
      <div className="admin-panel-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="admin-panel-header">
          <h2>🔧 Gestão Centralizada</h2>
          <button className="admin-panel-close" onClick={onClose}>✕</button>
        </div>

        {/* Mensagens de Feedback */}
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {isLoading ? (
          <div style={{ padding: '20px', textAlign: 'center' }}>Carregando...</div>
        ) : (
          <div className="admin-panel-content-two-columns">
            {/* BLOCO 1: GERENCIAR CLIENTES */}
            <div className="admin-column">
              <div className="admin-card">
                <div className="admin-card-header">
                  <span className="admin-card-icon">🏢</span>
                  <h3>Gerenciar Clientes</h3>
                </div>

                {/* Criar Novo Cliente */}
                <div className="admin-section-block">
                  <div className="admin-section-title">
                    <span className="admin-section-icon">➕</span>
                    <strong>Novo Cliente</strong>
                  </div>
                  <form onSubmit={handleCreateClient} className="admin-form">
                    <input
                      type="text"
                      placeholder="Nome da Empresa"
                      value={newClientForm.name}
                      onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
                      className="admin-input"
                    />
                    <input
                      type="text"
                      placeholder="CNPJ (opcional)"
                      value={newClientForm.cnpj}
                      onChange={(e) => setNewClientForm({ ...newClientForm, cnpj: e.target.value })}
                      className="admin-input"
                    />
                    <textarea
                      placeholder="Descrição (opcional)"
                      value={newClientForm.description}
                      onChange={(e) => setNewClientForm({ ...newClientForm, description: e.target.value })}
                      className="admin-input admin-textarea"
                    />
                    <button type="submit" className="btn btn-primary btn-full">Criar Cliente</button>
                  </form>
                </div>

                <div className="admin-divider"></div>

                {/* Lista de Clientes */}
                <div className="admin-section-block">
                  <div className="admin-section-title">
                    <span className="admin-section-icon">📋</span>
                    <strong>Clientes Cadastrados</strong>
                    <span className="admin-badge">{clients.length}</span>
                  </div>
                  <div className="admin-clients-list-container">
                    {clients.length === 0 ? (
                      <div className="admin-empty-state">
                        <p>Nenhum cliente cadastrado</p>
                        <span>Crie um novo cliente para começar</span>
                      </div>
                    ) : (
                      clients.map((client) => (
                        <div key={client.id} className="admin-client-card">
                          <div className="admin-client-info">
                            <div className="admin-client-name">{client.name}</div>
                            {client.cnpj && <div className="admin-client-cnpj">{client.cnpj}</div>}
                            {client.description && <div className="admin-client-desc">{client.description}</div>}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="admin-card-footer">
                  <span className="admin-stat-label">Total de clientes:</span>
                  <span className="admin-stat-value">{clients.length}</span>
                </div>
              </div>
            </div>

            {/* BLOCO 2: GERENCIAR USUÁRIOS */}
            <div className="admin-column">
              <div className="admin-card">
                <div className="admin-card-header">
                  <span className="admin-card-icon">👥</span>
                  <h3>Gerenciar Usuários</h3>
                </div>

                {/* Criar Novo Usuário */}
                <div className="admin-section-block">
                  <div className="admin-section-title">
                    <span className="admin-section-icon">➕</span>
                    <strong>Novo Usuário</strong>
                  </div>
                  <form onSubmit={handleCreateUser} className="admin-form">
                    <input
                      type="text"
                      placeholder="Nome completo"
                      value={newUserForm.name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                      className="admin-input"
                    />
                    <input
                      type="email"
                      placeholder="Email"
                      value={newUserForm.email}
                      onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                      className="admin-input"
                    />
                    <input
                      type="password"
                      placeholder="Senha"
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                      className="admin-input"
                    />
                    <input
                      type="password"
                      placeholder="Confirmar Senha"
                      value={newUserForm.confirmPassword}
                      onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })}
                      className="admin-input"
                    />
                    <button type="submit" className="btn btn-primary btn-full">Criar Usuário</button>
                  </form>
                </div>

                <div className="admin-divider"></div>

                {/* Lista de Usuários */}
                <div className="admin-section-block">
                  <div className="admin-section-title">
                    <span className="admin-section-icon">📋</span>
                    <strong>Usuários Cadastrados</strong>
                    <span className="admin-badge">{users.length}</span>
                  </div>
                  <div className="admin-users-list-container">
                    {users.length === 0 ? (
                      <div className="admin-empty-state">
                        <p>Nenhum usuário cadastrado</p>
                        <span>Crie um novo usuário para começar</span>
                      </div>
                    ) : (
                      users.map((user) => (
                        <div key={user.uid} className="admin-user-card">
                          <div className="admin-user-info">
                            <div className="admin-user-name">{user.name || user.email}</div>
                            <div className="admin-user-email">{user.email}</div>
                          </div>
                          <div className="admin-user-actions">
                            {clients.length > 0 && (
                              <div className="admin-client-selector">
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleLinkClient(user.uid, e.target.value);
                                    }
                                  }}
                                  className="admin-select-small"
                                  title="Vincular a um cliente"
                                >
                                  <option value="">+ Vincular cliente</option>
                                  {clients
                                    .filter((c) => !user.clientIds?.includes(c.id))
                                    .map((client) => (
                                      <option key={client.id} value={client.id}>
                                        {client.name}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}
                            {user.clientIds && user.clientIds.length > 0 && (
                              <div className="admin-user-clients">
                                {user.clientIds.map((clientId) => {
                                  const client = clients.find((c) => c.id === clientId);
                                  return (
                                    <div key={clientId} className="admin-client-badge">
                                      {client?.name || clientId}
                                      <button
                                        type="button"
                                        className="admin-remove-client"
                                        onClick={() => handleUnlinkClient(user.uid, clientId)}
                                        title="Desvincu lar cliente"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="admin-delete-user"
                            onClick={() => handleDeleteUser(user.uid)}
                            title="Deletar usuário"
                          >
                            🗑️
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="admin-card-footer">
                  <span className="admin-stat-label">Total de usuários:</span>
                  <span className="admin-stat-value">{users.length}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
