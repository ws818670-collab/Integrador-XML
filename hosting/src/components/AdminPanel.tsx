/**
 * Painel de Gestão Centralizada - Versão com Abas e Toggles
 * Arquivo: hosting/src/components/AdminPanel.tsx
 * Design seguindo padrão profissional com abas, toggles e tabelas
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
import { GroupsManagement } from './GroupsManagement';
import type { UserProfile } from '../types/auth';
import '../styles/admin-panel-tabs.css';

interface AdminPanelProps {
  isOpen?: boolean;
  onClose: () => void;
  mode?: 'modal' | 'page';
  onBack?: () => void;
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

type ActiveTab = 'usuarios' | 'clientes' | 'grupos';

export function AdminPanel({ isOpen = false, onClose, mode = 'modal', onBack }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('clientes');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);

  // Estados para formulário de novo cliente
  const [newClientForm, setNewClientForm] = useState({
    name: '',
    cnpj: '',
    description: '',
    enabledModels: { '55': true, '57': true },
  });

  // Estados para edição
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingModels, setEditingModels] = useState<{ '55': boolean; '57': boolean }>({ '55': true, '57': true });

  // Estados para novo usuário
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    password: '',
    name: '',
    confirmPassword: '',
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
      
      // Normalizar enabledModels para sempre ser um array
      const normalizedClients = loadedClients.map(client => ({
        ...client,
        enabledModels: normalizeEnabledModels(client.enabledModels)
      }));
      
      setClients(normalizedClients);
      setError('');
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      setError('Erro ao carregar dados');
    } finally {
      setIsLoading(false);
    }
  };

  // Função para normalizar enabledModels (pode vir como array ou objeto)
  const normalizeEnabledModels = (enabledModels: any): ('55' | '57')[] => {
    if (!enabledModels) return ['55', '57'];
    
    // Se for objeto { '55': boolean, '57': boolean }
    if (typeof enabledModels === 'object' && !Array.isArray(enabledModels)) {
      const result: ('55' | '57')[] = [];
      if (enabledModels['55']) result.push('55');
      if (enabledModels['57']) result.push('57');
      return result.length > 0 ? result : ['55', '57'];
    }
    
    // Se for array, retorna como está
    if (Array.isArray(enabledModels)) {
      return enabledModels.length > 0 ? enabledModels : ['55', '57'];
    }
    
    // Padrão
    return ['55', '57'];
  };

  // Handlers para usuários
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

  // Handlers para clientes
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientForm.name) {
      setError('Nome da empresa é obrigatório');
      return;
    }

    try {
      const enabledModels = Object.keys(newClientForm.enabledModels).filter(
        (key) => newClientForm.enabledModels[key as keyof typeof newClientForm.enabledModels]
      ) as ('55' | '57')[];

      await createClient(
        newClientForm.name,
        newClientForm.cnpj,
        newClientForm.description,
        enabledModels
      );
      setSuccess('✅ Cliente criado com sucesso!');
      setNewClientForm({ name: '', cnpj: '', description: '', enabledModels: { '55': true, '57': true } });
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao criar cliente');
    }
  };

  const handleEditClientModels = (clientId: string, enabledModels: any) => {
    setEditingClientId(clientId);
    const normalized = normalizeEnabledModels(enabledModels);
    setEditingModels({
      '55': normalized.includes('55'),
      '57': normalized.includes('57'),
    });
  };

  const handleSaveClientModels = async () => {
    if (!editingClientId) return;
    try {
      const enabledModels = Object.keys(editingModels).filter(
        (key) => editingModels[key as keyof typeof editingModels]
      ) as ('55' | '57')[];

      await updateClientEnabledModels(editingClientId, enabledModels);
      setSuccess('✅ Modelos atualizados!');
      setEditingClientId(null);
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao atualizar modelos');
    }
  };

  const handleLinkClient = async (userId: string, clientId: string) => {
    try {
      await linkClientToUser(userId, clientId);
      setSuccess('✅ Usuário vinculado ao cliente!');
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao vincular usuário');
    }
  };

  const handleUnlinkClient = async (userId: string, clientId: string) => {
    try {
      await unlinkClientFromUser(userId, clientId);
      setSuccess('✅ Usuário desvinculado!');
      await loadData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Erro ao desvincular usuário');
    }
  };

  if (mode === 'modal' && !isOpen) return null;

  const handleClose = onBack || onClose;

  const nonAdminUsers = users.filter(u => u.role !== 'admin');

  const panelContent = (
    <>
      {/* Header */}
      <div className="admin-header">
        <h1>Gestão Centralizada</h1>
        {mode === 'page' ? (
          <button className="admin-close-btn" onClick={handleClose}>← Voltar</button>
        ) : (
          <button className="admin-close-btn" onClick={handleClose}>✕</button>
        )}
      </div>

        {/* Alertas */}
        {error && <div className="admin-alert alert-error">{error}</div>}
        {success && <div className="admin-alert alert-success">{success}</div>}

        {isLoading ? (
          <div className="admin-loading">⏳ Carregando...</div>
        ) : (
          <>
            {/* Abas */}
            <div className="admin-tabs">
              <button
                className={`tab-btn ${activeTab === 'usuarios' ? 'active' : ''}`}
                onClick={() => setActiveTab('usuarios')}
              >
                👤 Usuários
              </button>
              <button
                className={`tab-btn ${activeTab === 'clientes' ? 'active' : ''}`}
                onClick={() => setActiveTab('clientes')}
              >
                🏢 Clientes
              </button>
              <button
                className={`tab-btn ${activeTab === 'grupos' ? 'active' : ''}`}
                onClick={() => setActiveTab('grupos')}
              >
                👥 Grupos
              </button>
            </div>

            <div className="admin-content">
              {/* ABA: USUÁRIOS */}
              {activeTab === 'usuarios' && (
                <div className="tab-panel">
                  {/* Formulário de Novo Usuário */}
                  <section className="form-section">
                    <h2>Cadastro de Usuário</h2>
                    <form onSubmit={handleCreateUser} className="admin-form-grid">
                      <div className="form-group">
                        <label>Nome Completo *</label>
                        <input
                          type="text"
                          placeholder="João Silva"
                          value={newUserForm.name}
                          onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label>Email *</label>
                        <input
                          type="email"
                          placeholder="joao@empresa.com"
                          value={newUserForm.email}
                          onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label>Senha *</label>
                        <input
                          type="password"
                          placeholder="••••••••"
                          value={newUserForm.password}
                          onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label>Confirmar Senha *</label>
                        <input
                          type="password"
                          placeholder="••••••••"
                          value={newUserForm.confirmPassword}
                          onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px' }}>
                        <button type="submit" className="btn btn-primary">
                          Salvar
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setNewUserForm({ email: '', password: '', name: '', confirmPassword: '' })}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Lista de Usuários */}
                  <section className="list-section">
                    <h2>Lista de Usuários</h2>
                    <div className="table-wrapper">
                      {nonAdminUsers.length === 0 ? (
                        <div className="empty-state">
                          <p>Nenhum usuário cadastrado</p>
                        </div>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Nome</th>
                              <th>Email</th>
                              <th>Clientes</th>
                              <th style={{ textAlign: 'center' }}>Ações</th>
                            </tr>
                          </thead>
                          <tbody>
                            {nonAdminUsers.map((user) => (
                              <tr key={user.uid}>
                                <td><strong>{user.name || user.email.split('@')[0]}</strong></td>
                                <td className="text-muted">{user.email}</td>
                                <td>
                                  {user.clientIds?.length > 0 ? (
                                    <div className="client-list">
                                      {user.clientIds.map((cid) => {
                                        const client = clients.find(c => c.id === cid);
                                        return <span key={cid} className="badge">{client?.name}</span>;
                                      })}
                                    </div>
                                  ) : (
                                    <span className="text-muted">—</span>
                                  )}
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <button
                                    className="action-btn delete"
                                    onClick={() => handleDeleteUser(user.uid)}
                                    title="Deletar"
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
                </div>
              )}

              {/* ABA: CLIENTES */}
              {activeTab === 'clientes' && (
                <div className="tab-panel">
                  {/* Formulário de Novo Cliente */}
                  <section className="form-section">
                    <h2>Cadastro de Cliente</h2>
                    <form onSubmit={handleCreateClient} className="admin-form-grid">
                      <div className="form-group">
                        <label>Nome do Cliente *</label>
                        <input
                          type="text"
                          placeholder="Digite o nome do cliente"
                          value={newClientForm.name}
                          onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label>CNPJ</label>
                        <input
                          type="text"
                          placeholder="00.000.000/0000-00"
                          value={newClientForm.cnpj}
                          onChange={(e) => setNewClientForm({ ...newClientForm, cnpj: e.target.value })}
                          className="form-input"
                        />
                      </div>
                      <div style={{ gridColumn: '1 / -1' }} className="form-group">
                        <label>Descrição</label>
                        <textarea
                          placeholder="Descrição do cliente"
                          value={newClientForm.description}
                          onChange={(e) => setNewClientForm({ ...newClientForm, description: e.target.value })}
                          className="form-input"
                          rows={2}
                        />
                      </div>

                      {/* Seleção de Modelos (simplificada) */}
                      <div style={{ gridColumn: '1 / -1' }} className="form-group">
                        <label>Modelos habilitados</label>
                        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px' }}>
                            <input
                              type="checkbox"
                              checked={newClientForm.enabledModels['55']}
                              onChange={(e) =>
                                setNewClientForm({
                                  ...newClientForm,
                                  enabledModels: { ...newClientForm.enabledModels, '55': e.target.checked }
                                })
                              }
                            />
                            <div>
                              <div style={{ fontWeight: 600 }}>NF-e (Modelo 55)</div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>Notas fiscais de produto</div>
                            </div>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px' }}>
                            <input
                              type="checkbox"
                              checked={newClientForm.enabledModels['57']}
                              onChange={(e) =>
                                setNewClientForm({
                                  ...newClientForm,
                                  enabledModels: { ...newClientForm.enabledModels, '57': e.target.checked }
                                })
                              }
                            />
                            <div>
                              <div style={{ fontWeight: 600 }}>CT-e (Modelo 57)</div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>Conhecimentos de transporte</div>
                            </div>
                          </label>
                        </div>
                      </div>

                      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px' }}>
                        <button type="submit" className="btn btn-primary">
                          Salvar
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setNewClientForm({ name: '', cnpj: '', description: '', enabledModels: { '55': true, '57': true } })}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Lista de Clientes */}
                  <section className="list-section">
                    <div className="list-header">
                      <h2>Lista de Clientes</h2>
                    </div>
                    <div className="table-wrapper">
                      {clients.length === 0 ? (
                        <div className="empty-state">
                          <p>Nenhum cliente cadastrado</p>
                        </div>
                      ) : (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Cliente</th>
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
                                <>
                                  <tr key={client.id} className={isEditing ? 'editing' : ''}>
                                  <td><strong>{client.name}</strong></td>
                                  <td className="text-muted">{client.cnpj || '—'}</td>

                                  {/* Modelos */}
                                  <td>
                                    {isEditing ? (
                                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <input
                                            type="checkbox"
                                            checked={editingModels['55']}
                                            onChange={(e) =>
                                              setEditingModels({ ...editingModels, '55': e.target.checked })
                                            }
                                          />
                                          <span>NF-e 55</span>
                                        </label>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <input
                                            type="checkbox"
                                            checked={editingModels['57']}
                                            onChange={(e) =>
                                              setEditingModels({ ...editingModels, '57': e.target.checked })
                                            }
                                          />
                                          <span>CT-e 57</span>
                                        </label>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                        {enabledModels.includes('55') ? (
                                          <span className="badge">NF-e 55</span>
                                        ) : (
                                          <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>NF-e 55</span>
                                        )}
                                        {enabledModels.includes('57') ? (
                                          <span className="badge">CT-e 57</span>
                                        ) : (
                                          <span className="badge" style={{ background: '#f1f5f9', color: '#64748b' }}>CT-e 57</span>
                                        )}
                                      </div>
                                    )}
                                  </td>

                                  {/* Ações */}
                                  <td style={{ textAlign: 'center' }}>
                                    {isEditing ? (
                                      <div className="action-buttons">
                                        <button
                                          className="action-btn save"
                                          onClick={handleSaveClientModels}
                                          title="Salvar"
                                        >
                                          ✓
                                        </button>
                                        <button
                                          className="action-btn cancel"
                                          onClick={() => setEditingClientId(null)}
                                          title="Cancelar"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="action-buttons">
                                        <button
                                          className="action-btn edit"
                                          onClick={() => handleEditClientModels(client.id, enabledModels)}
                                          title="Editar"
                                        >
                                          ✎
                                        </button>
                                        <button
                                          className="action-btn"
                                          onClick={() => setExpandedClientId(expandedClientId === client.id ? null : client.id)}
                                          title="Vincular usuários"
                                          style={{ backgroundColor: '#3b82f6', color: 'white', padding: '4px 8px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                                        >
                                          👥
                                        </button>
                                        <button
                                          className="action-btn delete"
                                          title="Deletar"
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>

                                {/* Linha Expansível - Vincular Usuários */}
                                {expandedClientId === client.id && (
                                  <tr style={{ backgroundColor: '#f0f4f8' }}>
                                    <td colSpan={4} style={{ padding: '16px' }}>
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                        <h4 style={{ margin: '0', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                                          👤 Usuários Vinculados
                                        </h4>
                                        
                                        {/* Lista de usuários vinculados */}
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                          {users.filter(u => u.clientIds.includes(client.id)).length === 0 ? (
                                            <div style={{ fontSize: '12px', color: '#64748b' }}>Nenhum usuário vinculado</div>
                                          ) : (
                                            users.filter(u => u.clientIds.includes(client.id)).map(user => (
                                              <div key={user.uid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px', backgroundColor: '#ffffff', borderRadius: '4px', fontSize: '12px' }}>
                                                <div>
                                                  <div style={{ fontWeight: '500', color: '#1e293b' }}>{user.name}</div>
                                                  <div style={{ fontSize: '11px', color: '#64748b' }}>{user.email}</div>
                                                </div>
                                                <button
                                                  onClick={() => handleUnlinkClient(user.uid, client.id)}
                                                  style={{ padding: '4px 8px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}
                                                >
                                                  🗑️ Remover
                                                </button>
                                              </div>
                                            ))
                                          )}
                                        </div>

                                        {/* Adicionar novo usuário */}
                                        <div style={{ paddingTop: '10px', borderTop: '1px solid #cbd5e1' }}>
                                          <div style={{ fontSize: '12px', fontWeight: '600', color: '#1e293b', marginBottom: '6px' }}>
                                            ➕ Adicionar Usuário
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '120px', overflowY: 'auto' }}>
                                            {users.filter(u => u.role !== 'admin' && !u.clientIds.includes(client.id)).length === 0 ? (
                                              <div style={{ fontSize: '11px', color: '#64748b' }}>Todos os usuários já estão vinculados</div>
                                            ) : (
                                              users.filter(u => u.role !== 'admin' && !u.clientIds.includes(client.id)).map(user => (
                                                <button
                                                  key={user.uid}
                                                  onClick={() => handleLinkClient(user.uid, client.id)}
                                                  style={{ padding: '6px 8px', backgroundColor: '#dbeafe', color: '#1e40af', border: '1px solid #93c5fd', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: '500', textAlign: 'left' }}
                                                >
                                                  + {user.name}
                                                </button>
                                              ))
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                                </>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </section>
                </div>
              )}

              {/* ABA: GRUPOS */}
              {activeTab === 'grupos' && (
                <div className="tab-panel">
                  <section className="form-section">
                    <h2>Gerenciamento de Grupos</h2>
                    <GroupsManagement 
                      users={users} 
                      clients={clients}
                      onRefresh={loadData}
                    />
                  </section>
                </div>
              )}
            </div>
          </>
        )}
    </>
  );

  if (mode === 'page') {
    return (
      <div className="admin-modal" style={{ position: 'relative', inset: 'auto', boxShadow: 'none' }}>
        {panelContent}
      </div>
    );
  }

  return (
    <div className="admin-overlay" onClick={handleClose}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        {panelContent}
      </div>
    </div>
  );
}
