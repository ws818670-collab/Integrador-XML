/**
 * Painel de Gestão Centralizada (Modal) - Versão Melhorada
 * Arquivo: hosting/src/components/AdminPanel.tsx
 * Layout profissional com tabelas, cards e melhor organização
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
  updateClientEnabledModels,
} from '../services/authService';
import type { UserProfile } from '../types/auth';
import '../styles/admin-panel-improved.css';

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
  enabledModels?: ('55' | '57')[];
}

export function AdminPanel({ isOpen, onClose }: AdminPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [draggedUser, setDraggedUser] = useState<string | null>(null);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingModels, setEditingModels] = useState<('55' | '57')[]>(['55', '57']);

  const [newUserForm, setNewUserForm] = useState({
    email: '',
    password: '',
    name: '',
    confirmPassword: '',
  });

  const [newClientForm, setNewClientForm] = useState({
    name: '',
    cnpj: '',
    description: '',
    enabledModels: ['55', '57'] as ('55' | '57')[],
  });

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
      await createClient(
        newClientForm.name,
        newClientForm.cnpj,
        newClientForm.description,
        newClientForm.enabledModels
      );
      setSuccess('✅ Cliente criado com sucesso!');
      setNewClientForm({ name: '', cnpj: '', description: '', enabledModels: ['55', '57'] });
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

  const handleEditClientModels = (clientId: string, enabledModels: ('55' | '57')[]) => {
    setEditingClientId(clientId);
    setEditingModels(enabledModels);
  };

  const handleSaveClientModels = async () => {
    if (!editingClientId) return;
    try {
      await updateClientEnabledModels(editingClientId, editingModels);
      setSuccess('✅ Modelos do cliente atualizados!');
      setEditingClientId(null);
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao atualizar modelos');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="admin-panel-overlay" onClick={onClose}>
      <div className="admin-panel-modal-large" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="admin-panel-header-large">
          <div>
            <h2>🔧 Gestão Centralizada</h2>
            <p>Gerenciar usuários, clientes e permissões</p>
          </div>
          <button className="admin-panel-close" onClick={onClose}>✕</button>
        </div>

        {/* Mensagens de Feedback */}
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {isLoading ? (
          <div style={{ padding: '60px 40px', textAlign: 'center', color: '#94a3b8' }}>
            <div style={{ fontSize: '32px', marginBottom: '16px' }}>⏳</div>
            <div style={{ fontSize: '16px', fontWeight: '500' }}>Carregando dados...</div>
          </div>
        ) : (
          <div className="admin-content-grid">
            {/* SEÇÃO 1: NOVO USUÁRIO */}
            <section className="admin-section-card">
              <div className="section-title">
                <span className="section-icon">👤</span>
                <div>
                  <h3>Novo Usuário</h3>
                  <p>Criar conta de acesso</p>
                </div>
              </div>
              <form onSubmit={handleCreateUser} className="admin-form">
                <div className="form-group">
                  <label>Nome Completo</label>
                  <input
                    type="text"
                    placeholder="João Silva"
                    value={newUserForm.name}
                    onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    placeholder="joao@empresa.com"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Senha</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Confirmar Senha</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={newUserForm.confirmPassword}
                      onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-block">
                  ✓ Criar Usuário
                </button>
              </form>
              <div className="section-info">
                <strong>{users.filter(u => u.role !== 'admin').length}</strong> usuários cadastrados
              </div>
            </section>

            {/* SEÇÃO 2: NOVO CLIENTE */}
            <section className="admin-section-card">
              <div className="section-title">
                <span className="section-icon">🏢</span>
                <div>
                  <h3>Novo Cliente</h3>
                  <p>Registrar empresa</p>
                </div>
              </div>
              <form onSubmit={handleCreateClient} className="admin-form">
                <div className="form-group">
                  <label>Nome da Empresa</label>
                  <input
                    type="text"
                    placeholder="Cummins Brasil"
                    value={newClientForm.name}
                    onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="form-group">
                  <label>CNPJ (opcional)</label>
                  <input
                    type="text"
                    placeholder="00.000.000/0000-00"
                    value={newClientForm.cnpj}
                    onChange={(e) => setNewClientForm({ ...newClientForm, cnpj: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="form-group">
                  <label>Descrição (opcional)</label>
                  <textarea
                    placeholder="Ex: Fabricante de motores"
                    value={newClientForm.description}
                    onChange={(e) => setNewClientForm({ ...newClientForm, description: e.target.value })}
                    className="admin-input"
                    rows={3}
                  />
                </div>
                <div className="form-group">
                  <label>📋 Modelos Habilitados</label>
                  <div className="checkbox-group">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={newClientForm.enabledModels.includes('55')}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewClientForm({ ...newClientForm, enabledModels: [...newClientForm.enabledModels, '55'] });
                          } else {
                            setNewClientForm({ ...newClientForm, enabledModels: newClientForm.enabledModels.filter(m => m !== '55') });
                          }
                        }}
                      />
                      <span>📄 NF-e Modelo 55</span>
                    </label>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={newClientForm.enabledModels.includes('57')}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewClientForm({ ...newClientForm, enabledModels: [...newClientForm.enabledModels, '57'] });
                          } else {
                            setNewClientForm({ ...newClientForm, enabledModels: newClientForm.enabledModels.filter(m => m !== '57') });
                          }
                        }}
                      />
                      <span>🚚 CT-e Modelo 57</span>
                    </label>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-block">
                  ✓ Criar Cliente
                </button>
              </form>
              <div className="section-info">
                <strong>{clients.length}</strong> clientes cadastrados
              </div>
            </section>

            {/* SEÇÃO 3: USUÁRIOS */}
            <section className="admin-section-full">
              <div className="section-title">
                <span className="section-icon">👥</span>
                <div>
                  <h3>Usuários Cadastrados</h3>
                  <p>Gerenciar contas de acesso</p>
                </div>
              </div>
              <div className="admin-table-wrapper">
                {users.filter(u => u.role !== 'admin').length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <p>Nenhum usuário criado ainda</p>
                  </div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nome</th>
                        <th>Email</th>
                        <th>Clientes Vinculados</th>
                        <th style={{ textAlign: 'center' }}>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.uid}>
                          <td>
                            <strong>{user.name || user.email.split('@')[0]}</strong>
                          </td>
                          <td className="text-muted">{user.email}</td>
                          <td>
                            {user.clientIds?.length > 0 ? (
                              <div className="client-badges">
                                {user.clientIds.map((clientId) => {
                                  const client = clients.find((c) => c.id === clientId);
                                  return (
                                    <span key={clientId} className="badge badge-info">
                                      {client?.name || clientId}
                                      <button
                                        type="button"
                                        className="badge-remove"
                                        onClick={() => handleUnlinkClient(user.uid, clientId)}
                                        title="Remover vínculo"
                                      >
                                        ✕
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-icon btn-danger"
                              onClick={() => handleDeleteUser(user.uid)}
                              title="Deletar usuário"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* SEÇÃO 4: CLIENTES */}
            <section className="admin-section-full">
              <div className="section-title">
                <span className="section-icon">🏢</span>
                <div>
                  <h3>Clientes Cadastrados</h3>
                  <p>Gerenciar empresas e suas permissões</p>
                </div>
              </div>
              <div className="admin-table-wrapper">
                {clients.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <p>Nenhum cliente criado ainda</p>
                  </div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Empresa</th>
                        <th>CNPJ</th>
                        <th>Modelos</th>
                        <th style={{ textAlign: 'center' }}>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clients.map((client) => {
                        const enabledModels = client.enabledModels || ['55', '57'];
                        const isEditing = editingClientId === client.id;

                        return (
                          <tr key={client.id} className={isEditing ? 'row-editing' : ''}>
                            <td>
                              <strong>{client.name}</strong>
                            </td>
                            <td className="text-muted">{client.cnpj || '—'}</td>
                            <td>
                              {isEditing ? (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <label className="checkbox-inline">
                                    <input
                                      type="checkbox"
                                      checked={editingModels.includes('55')}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setEditingModels([...editingModels, '55']);
                                        } else {
                                          setEditingModels(editingModels.filter(m => m !== '55'));
                                        }
                                      }}
                                    />
                                    <span>55</span>
                                  </label>
                                  <label className="checkbox-inline">
                                    <input
                                      type="checkbox"
                                      checked={editingModels.includes('57')}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setEditingModels([...editingModels, '57']);
                                        } else {
                                          setEditingModels(editingModels.filter(m => m !== '57'));
                                        }
                                      }}
                                    />
                                    <span>57</span>
                                  </label>
                                </div>
                              ) : (
                                <div className="model-badges">
                                  {enabledModels.includes('55') && (
                                    <span className="badge badge-success">📄 55</span>
                                  )}
                                  {enabledModels.includes('57') && (
                                    <span className="badge badge-success">🚚 57</span>
                                  )}
                                  {enabledModels.length === 0 && (
                                    <span className="badge badge-danger">Nenhum</span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {isEditing ? (
                                <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                  <button
                                    type="button"
                                    className="btn btn-icon btn-success"
                                    onClick={handleSaveClientModels}
                                    title="Salvar"
                                  >
                                    ✓
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-icon btn-secondary"
                                    onClick={() => setEditingClientId(null)}
                                    title="Cancelar"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-icon btn-primary"
                                  onClick={() => handleEditClientModels(client.id, enabledModels)}
                                  title="Editar modelos"
                                >
                                  ✎
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* SEÇÃO 5: ASSOCIAÇÕES */}
            <section className="admin-section-full">
              <div className="section-title">
                <span className="section-icon">🔗</span>
                <div>
                  <h3>Vincular Usuários a Clientes</h3>
                  <p>Arraste usuários para a coluna de clientes</p>
                </div>
              </div>
              <div className="drag-drop-container">
                <div className="drag-drop-column">
                  <h4>👤 Usuários Disponíveis</h4>
                  <div className="drag-drop-list">
                    {users.filter(u => u.role !== 'admin').length === 0 ? (
                      <div className="empty-state-small">
                        <p>Nenhum usuário</p>
                      </div>
                    ) : (
                      users.map((user) => (
                        <div
                          key={user.uid}
                          draggable
                          onDragStart={(e) => {
                            setDraggedUser(user.uid);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => setDraggedUser(null)}
                          className={`drag-item ${draggedUser === user.uid ? 'dragging' : ''}`}
                        >
                          <div className="drag-item-name">{user.name || user.email}</div>
                          <div className="drag-item-email">{user.email}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="drag-drop-column">
                  <h4>🏢 Clientes (Drop Zone)</h4>
                  <div className="drag-drop-list">
                    {clients.length === 0 ? (
                      <div className="empty-state-small">
                        <p>Nenhum cliente</p>
                      </div>
                    ) : (
                      clients.map((client) => (
                        <div
                          key={client.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedUser) {
                              handleLinkClient(draggedUser, client.id);
                              setDraggedUser(null);
                            }
                          }}
                          className={`drop-zone ${draggedUser ? 'active' : ''}`}
                        >
                          <div className="drop-zone-name">{client.name}</div>
                          {client.cnpj && <div className="drop-zone-cnpj">{client.cnpj}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
