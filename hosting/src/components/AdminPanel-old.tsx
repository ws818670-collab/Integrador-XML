/**
 * Painel de Gestão Centralizada (Modal)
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
  updateClientEnabledModels,
} from '../services/authService';
import type { UserProfile } from '../types/auth';
import '../styles/admin-panel.css';
import '../styles/admin-panel-additions.css';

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
    enabledModels: ['55', '57'] as ('55' | '57')[],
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

  const handleDragStart = (userId: string) => {
    setDraggedUser(userId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (clientId: string) => {
    if (draggedUser) {
      handleLinkClient(draggedUser, clientId);
      setDraggedUser(null);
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
        <div className="admin-panel-header">
          <h2>🔧 Gestão Centralizada de Usuários e Clientes</h2>
          <button className="admin-panel-close" onClick={onClose}>✕</button>
        </div>

        {/* Mensagens de Feedback */}
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {isLoading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#666' }}>⏳ Carregando dados...</div>
        ) : (
          <div className="admin-panel-content-new">
            {/* Coluna 1: Novo Usuário */}
            <div className="admin-column">
              <h3>➕ Novo Usuário</h3>
              <form onSubmit={handleCreateUser}>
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
                <button type="submit" className="btn btn-primary">Criar Usuário</button>
              </form>

              <div style={{ marginTop: '20px', fontSize: '12px', color: '#666' }}>
                Total de usuários: {users.length}
              </div>
            </div>

            {/* Coluna 2: Novo Cliente */}
            <div className="admin-column">
              <h3>➕ Novo Cliente</h3>
              <form onSubmit={handleCreateClient}>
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
                <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}>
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
                      style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                    />
                    <span>📄 NF-e Modelo 55</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}>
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
                      style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                    />
                    <span>🚚 CT-e Modelo 57</span>
                  </label>
                </div>
                <button type="submit" className="btn btn-primary">Criar Cliente</button>
              </form>

              <div style={{ marginTop: '20px', fontSize: '12px', color: '#666' }}>
                Total de clientes: {clients.length}
              </div>
            </div>

            {/* Coluna 3: Associações */}
            <div className="admin-column">
              <h3>🔗 Associar Usuários (Drag & Drop)</h3>
              <div className="admin-users-list">
                <strong>👤 Usuários Disponíveis:</strong>
                {users.map((user) => (
                  <div
                    key={user.uid}
                    draggable
                    onDragStart={() => handleDragStart(user.uid)}
                    onDragEnd={() => setDraggedUser(null)}
                    className={`admin-user-item ${draggedUser === user.uid ? 'dragging' : ''}`}
                  >
                    <div className="admin-user-info">
                      <div className="admin-user-name">{user.name || user.email}</div>
                      <div className="admin-user-email">{user.email}</div>
                      <div className="admin-user-clients">
                        {user.clientIds?.length > 0 ? (
                          <>
                            {user.clientIds.map((clientId) => {
                              const client = clients.find((c) => c.id === clientId);
                              return (
                                <div key={clientId} className="admin-client-badge">
                                  {client?.name || clientId}
                                  <button
                                    type="button"
                                    className="admin-remove-client"
                                    onClick={() => handleUnlinkClient(user.uid, clientId)}
                                  >
                                    ✕
                                  </button>
                                </div>
                              );
                            })}
                          </>
                        ) : (
                          <div style={{ fontSize: '12px', color: '#999' }}>Sem clientes</div>
                        )}
                      </div>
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
                ))}
              </div>

              <div className="admin-clients-list">
                <strong>🏢 Clientes (arraste usuário aqui):</strong>
                {clients.map((client) => (
                  <div
                    key={client.id}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(client.id)}
                    className={`admin-client-item ${draggedUser ? 'droppable' : ''}`}
                  >
                    <div className="admin-client-name">{client.name}</div>
                    {client.cnpj && <div className="admin-client-cnpj">{client.cnpj}</div>}
                  </div>
                ))}
              </div>
            </div>

            {/* Coluna 4: Permissões de Modelos - Redesign */}
            <div className="admin-column">
              <h3>📋 Permissões de Modelos</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '500px', overflowY: 'auto', paddingRight: '8px' }}>
                {clients.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
                    <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
                    <div style={{ fontSize: '13px' }}>Nenhum cliente criado ainda</div>
                    <div style={{ fontSize: '11px', marginTop: '4px' }}>Crie um cliente à esquerda</div>
                  </div>
                ) : (
                  clients.map((client) => {
                    const enabledModels = client.enabledModels || ['55', '57'];
                    const isEditing = editingClientId === client.id;

                    return (
                      <div
                        key={client.id}
                        style={{
                          border: isEditing ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '12px',
                          backgroundColor: isEditing ? '#eff6ff' : '#ffffff',
                          transition: 'all 0.3s ease',
                          boxShadow: isEditing ? '0 4px 6px rgba(59, 130, 246, 0.1)' : 'none',
                        }}
                      >
                        {/* Cabeçalho do cliente */}
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          marginBottom: '10px'
                        }}>
                          <div>
                            <div style={{ margin: '0', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                              🏢 {client.name}
                            </div>
                          </div>
                          {!isEditing && (
                            <button
                              onClick={() => handleEditClientModels(client.id, enabledModels)}
                              style={{
                                padding: '4px 10px',
                                backgroundColor: '#3b82f6',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '11px',
                                fontWeight: '500',
                                whiteSpace: 'nowrap',
                                transition: 'all 0.2s',
                              }}
                              onMouseOver={(e) => {
                                (e.target as any).style.backgroundColor = '#2563eb';
                              }}
                              onMouseOut={(e) => {
                                (e.target as any).style.backgroundColor = '#3b82f6';
                              }}
                            >
                              ✎ Editar
                            </button>
                          )}
                        </div>

                        {isEditing ? (
                          /* Modo Edição */
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {/* Modelo 55 */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '8px',
                                backgroundColor: editingModels.includes('55') ? '#dbeafe' : '#f1f5f9',
                                borderRadius: '4px',
                                border: editingModels.includes('55') ? '1px solid #0ea5e9' : '1px solid #cbd5e1',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                              onClick={() => {
                                if (editingModels.includes('55')) {
                                  setEditingModels(editingModels.filter(m => m !== '55'));
                                } else {
                                  setEditingModels([...editingModels, '55']);
                                }
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={editingModels.includes('55')}
                                onChange={() => {}}
                                style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                              />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: '600', fontSize: '11px', color: '#1e293b' }}>
                                  📄 NF-e 55
                                </div>
                              </div>
                              <div style={{
                                padding: '2px 6px',
                                backgroundColor: editingModels.includes('55') ? '#10b981' : '#ef5350',
                                color: 'white',
                                borderRadius: '3px',
                                fontSize: '10px',
                                fontWeight: '600',
                              }}>
                                {editingModels.includes('55') ? '✓' : '✕'}
                              </div>
                            </div>

                            {/* Modelo 57 */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '8px',
                                backgroundColor: editingModels.includes('57') ? '#dbeafe' : '#f1f5f9',
                                borderRadius: '4px',
                                border: editingModels.includes('57') ? '1px solid #0ea5e9' : '1px solid #cbd5e1',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                              }}
                              onClick={() => {
                                if (editingModels.includes('57')) {
                                  setEditingModels(editingModels.filter(m => m !== '57'));
                                } else {
                                  setEditingModels([...editingModels, '57']);
                                }
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={editingModels.includes('57')}
                                onChange={() => {}}
                                style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                              />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: '600', fontSize: '11px', color: '#1e293b' }}>
                                  🚚 CT-e 57
                                </div>
                              </div>
                              <div style={{
                                padding: '2px 6px',
                                backgroundColor: editingModels.includes('57') ? '#10b981' : '#ef5350',
                                color: 'white',
                                borderRadius: '3px',
                                fontSize: '10px',
                                fontWeight: '600',
                              }}>
                                {editingModels.includes('57') ? '✓' : '✕'}
                              </div>
                            </div>

                            {/* Botões de Ação */}
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                              <button
                                onClick={handleSaveClientModels}
                                style={{
                                  flex: 1,
                                  padding: '6px',
                                  backgroundColor: '#10b981',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  transition: 'all 0.2s',
                                }}
                                onMouseOver={(e) => {
                                  (e.target as any).style.backgroundColor = '#059669';
                                }}
                                onMouseOut={(e) => {
                                  (e.target as any).style.backgroundColor = '#10b981';
                                }}
                              >
                                💾 Salvar
                              </button>
                              <button
                                onClick={() => setEditingClientId(null)}
                                style={{
                                  flex: 1,
                                  padding: '6px',
                                  backgroundColor: '#e5e7eb',
                                  color: '#374151',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  transition: 'all 0.2s',
                                }}
                                onMouseOver={(e) => {
                                  (e.target as any).style.backgroundColor = '#d1d5db';
                                }}
                                onMouseOut={(e) => {
                                  (e.target as any).style.backgroundColor = '#e5e7eb';
                                }}
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* Modo Visualização */
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {/* Status Modelo 55 */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px',
                              backgroundColor: enabledModels.includes('55') ? '#dcfce7' : '#fee2e2',
                              borderRadius: '4px',
                              borderLeft: `3px solid ${enabledModels.includes('55') ? '#22c55e' : '#ef4444'}`,
                            }}>
                              <span style={{ fontSize: '14px' }}>
                                {enabledModels.includes('55') ? '✅' : '❌'}
                              </span>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '11px', fontWeight: '600', color: '#1e293b' }}>
                                  Modelo 55
                                </div>
                              </div>
                              <span style={{
                                padding: '2px 6px',
                                backgroundColor: enabledModels.includes('55') ? '#22c55e' : '#ef4444',
                                color: 'white',
                                borderRadius: '3px',
                                fontSize: '9px',
                                fontWeight: '600',
                              }}>
                                {enabledModels.includes('55') ? 'ON' : 'OFF'}
                              </span>
                            </div>

                            {/* Status Modelo 57 */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px',
                              backgroundColor: enabledModels.includes('57') ? '#dcfce7' : '#fee2e2',
                              borderRadius: '4px',
                              borderLeft: `3px solid ${enabledModels.includes('57') ? '#22c55e' : '#ef4444'}`,
                            }}>
                              <span style={{ fontSize: '14px' }}>
                                {enabledModels.includes('57') ? '✅' : '❌'}
                              </span>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '11px', fontWeight: '600', color: '#1e293b' }}>
                                  Modelo 57
                                </div>
                              </div>
                              <span style={{
                                padding: '2px 6px',
                                backgroundColor: enabledModels.includes('57') ? '#22c55e' : '#ef4444',
                                color: 'white',
                                borderRadius: '3px',
                                fontSize: '9px',
                                fontWeight: '600',
                              }}>
                                {enabledModels.includes('57') ? 'ON' : 'OFF'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
