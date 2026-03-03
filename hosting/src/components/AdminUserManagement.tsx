/**
 * Painel de Gestão Centralizada (Admin Only)
 * Arquivo: hosting/src/components/AdminUserManagement.tsx
 * Refatorado para interface única e centralizada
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
  enabledModels?: ('55' | '57')[]; // Modelos habilitados para este cliente
}

export function AdminUserManagement({ onLogout, onNavigateToSystem }: AdminUserManagementProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [draggedUser, setDraggedUser] = useState<string | null>(null);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingModels, setEditingModels] = useState<('55' | '57')[]>(['55', '57']);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);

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
    userIds: [] as string[], // Usuários vinculados a este cliente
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
      setSuccess(`✅ Usuário ${newUserForm.name} criado!`);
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
      const newClient = await createClient(
        newClientForm.name,
        newClientForm.cnpj || undefined,
        newClientForm.description || undefined,
        newClientForm.enabledModels
      );

      // Vincular usuários ao cliente
      if (newClientForm.userIds.length > 0 && newClient?.id) {
        for (const userId of newClientForm.userIds) {
          try {
            await linkClientToUser(userId, newClient.id);
          } catch (err) {
            console.error(`Erro ao vincular usuário ${userId} ao cliente:`, err);
          }
        }
      }

      setSuccess(`✅ Cliente ${newClientForm.name} criado!`);
      setNewClientForm({ name: '', cnpj: '', description: '', enabledModels: ['55', '57'], userIds: [] });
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
      setSuccess('✅ Cliente vinculado!');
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
      setSuccess('✅ Vínculo removido!');
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao remover vínculo';
      setError(errorMessage);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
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
      setSuccess(`✅ Usuário ${userName} deletado!`);
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao deletar usuário';
      setError(errorMessage);
    }
  };

  const handleEditClientModels = (clientId: string, currentModels: ('55' | '57')[] | undefined) => {
    setEditingClientId(clientId);
    setEditingModels(currentModels || ['55', '57']);
  };

  const handleSaveClientModels = async () => {
    if (!editingClientId) return;
    
    try {
      await updateClientEnabledModels(editingClientId, editingModels);
      setSuccess('✅ Modelos atualizados com sucesso!');
      setEditingClientId(null);
      await loadData();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao atualizar modelos';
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr 1.2fr', gap: '20px', marginTop: '20px' }}>
        {/* COLUNA 1: Criar Usuário */}
        <div className="admin-section" style={{ minHeight: '600px' }}>
          <div className="section-header">
            <h2>➕ Novo Usuário</h2>
          </div>

          <form onSubmit={handleCreateUser} className="admin-form" style={{ gap: '12px', display: 'flex', flexDirection: 'column' }}>
            <div className="form-group">
              <label>Nome</label>
              <input
                type="text"
                value={newUserForm.name}
                onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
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
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                placeholder="joao@exemplo.com"
                required
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label>Senha</label>
              <input
                type="password"
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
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
                onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })}
                placeholder="Confirme a senha"
                required
                className="form-input"
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
              ✔️ Criar Usuário
            </button>
          </form>

          <div style={{ marginTop: '20px', padding: '12px', backgroundColor: '#f0f4f8', borderRadius: '6px', fontSize: '13px', color: '#475569' }}>
            <strong>Total de usuários:</strong> {users.filter(u => u.role !== 'admin').length}
          </div>
        </div>

        {/* COLUNA 2: Criar Cliente */}
        <div className="admin-section" style={{ minHeight: '600px' }}>
          <div className="section-header">
            <h2>➕ Novo Cliente</h2>
          </div>

          <form onSubmit={handleCreateClient} className="admin-form" style={{ gap: '12px', display: 'flex', flexDirection: 'column' }}>
            <div className="form-group">
              <label>Nome da Empresa</label>
              <input
                type="text"
                value={newClientForm.name}
                onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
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
                onChange={(e) => setNewClientForm({ ...newClientForm, cnpj: e.target.value })}
                placeholder="00.000.000/0000-00"
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label>Descrição (opcional)</label>
              <textarea
                value={newClientForm.description}
                onChange={(e) => setNewClientForm({ ...newClientForm, description: e.target.value })}
                placeholder="Descrição do cliente..."
                rows={3}
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                📋 Modelos Habilitados
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={newClientForm.enabledModels.includes('55')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setNewClientForm({
                          ...newClientForm,
                          enabledModels: [...newClientForm.enabledModels, '55']
                        });
                      } else {
                        setNewClientForm({
                          ...newClientForm,
                          enabledModels: newClientForm.enabledModels.filter(m => m !== '55')
                        });
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                  <span>NFe Modelo 55 (Nota Fiscal)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={newClientForm.enabledModels.includes('57')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setNewClientForm({
                          ...newClientForm,
                          enabledModels: [...newClientForm.enabledModels, '57']
                        });
                      } else {
                        setNewClientForm({
                          ...newClientForm,
                          enabledModels: newClientForm.enabledModels.filter(m => m !== '57')
                        });
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                  <span>CTe Modelo 57 (Conhecimento de Transporte)</span>
                </label>
              </div>
            </div>

            <div className="form-group">
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                👤 Usuários com Acesso
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto', padding: '8px', backgroundColor: '#f0f4f8', borderRadius: '6px' }}>
                {users.filter(u => u.role !== 'admin').length === 0 ? (
                  <div style={{ fontSize: '13px', color: '#64748b', padding: '8px' }}>
                    Nenhum usuário disponível. Crie usuários primeiro.
                  </div>
                ) : (
                  users.filter(u => u.role !== 'admin').map((user) => (
                    <label key={user.uid} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', padding: '6px', backgroundColor: '#fff', borderRadius: '4px' }}>
                      <input
                        type="checkbox"
                        checked={newClientForm.userIds.includes(user.uid)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewClientForm({
                              ...newClientForm,
                              userIds: [...newClientForm.userIds, user.uid]
                            });
                          } else {
                            setNewClientForm({
                              ...newClientForm,
                              userIds: newClientForm.userIds.filter(id => id !== user.uid)
                            });
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '13px' }}>{user.name} ({user.email})</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                ✔️ Criar Cliente
              </button>
              <button 
                type="button"
                onClick={() => setNewClientForm({ name: '', cnpj: '', description: '', enabledModels: ['55', '57'], userIds: [] })}
                style={{
                  flex: 1,
                  padding: '12px',
                  backgroundColor: '#e2e8f0',
                  color: '#475569',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '600',
                }}
              >
                Limpar
              </button>
            </div>
          </form>

          <div style={{ marginTop: '20px', padding: '12px', backgroundColor: '#f0f4f8', borderRadius: '6px', fontSize: '13px', color: '#475569' }}>
            <strong>Total de clientes:</strong> {clients.length}
          </div>
        </div>

        {/* COLUNA 3: Gerenciar Associações (Drag & Drop) */}
        <div className="admin-section" style={{ minHeight: '600px' }}>
          <div className="section-header">
            <h2>🔗 Associar (Drag & Drop)</h2>
            <p style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Arraste usuários para clientes
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '520px', overflowY: 'auto', paddingRight: '8px' }}>
            {/* Usuários Disponíveis */}
            <div>
              <h4 style={{ marginBottom: '8px', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>👤 Usuários</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                        padding: '10px',
                        backgroundColor: draggedUser === user.uid ? '#bfdbfe' : '#f0f4f8',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        cursor: 'grab',
                        fontSize: '13px',
                        userSelect: 'none',
                        transition: 'all 0.2s',
                      }}
                    >
                      <div style={{ fontWeight: '500', color: '#1e293b' }}>{user.name}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        Clientes: {user.clientIds.length}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Clientes com Drop Zone */}
            <div>
              <h4 style={{ marginBottom: '8px', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>🏢 Clientes</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {clients.map((client) => {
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
                            await handleLinkClient(draggedUser, client.id);
                          } catch (err) {
                            console.error(err);
                          }
                          setDraggedUser(null);
                        }
                      }}
                      style={{
                        border: draggedUser ? '2px solid #3b82f6' : '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '10px',
                        backgroundColor: draggedUser ? '#eff6ff' : '#f8fafc',
                        cursor: draggedUser ? 'drop' : 'default',
                        transition: 'all 0.2s',
                      }}
                    >
                      <div style={{ fontWeight: '600', fontSize: '13px', color: '#1e293b', marginBottom: '6px' }}>
                        {client.name}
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
                                onClick={() => handleUnlinkClient(user.uid, client.id)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#ef5350',
                                  cursor: 'pointer',
                                  fontSize: '12px',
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
                })}
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA 4: Editar Modelos dos Clientes - Redesign */}
        <div className="admin-section" style={{ minHeight: '600px' }}>
          <div className="section-header">
            <h2>📋 Permissões de Modelos</h2>
            <p style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
              Habilite/desabilite modelos fiscais por cliente
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto', paddingRight: '8px' }}>
            {clients.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
                <div style={{ fontSize: '13px' }}>Nenhum cliente criado ainda</div>
                <div style={{ fontSize: '11px', marginTop: '4px' }}>Crie um cliente na coluna ao lado</div>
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
                      padding: '16px',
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
                      marginBottom: '12px'
                    }}>
                      <div>
                        <h4 style={{ margin: '0', fontSize: '14px', fontWeight: '600', color: '#1e293b' }}>
                          🏢 {client.name}
                        </h4>
                        {client.cnpj && (
                          <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: '#64748b' }}>
                            {client.cnpj}
                          </p>
                        )}
                      </div>
                      {!isEditing && (
                        <button
                          onClick={() => handleEditClientModels(client.id, enabledModels)}
                          style={{
                            padding: '6px 12px',
                            backgroundColor: '#3b82f6',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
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
                          ✎ Editar Modelos
                        </button>
                      )}
                    </div>

                    {isEditing ? (
                      /* Modo Edição */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {/* Modelo 55 */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '12px',
                            backgroundColor: editingModels.includes('55') ? '#dbeafe' : '#f1f5f9',
                            borderRadius: '6px',
                            border: editingModels.includes('55') ? '2px solid #0ea5e9' : '1px solid #cbd5e1',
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
                            style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: '600', fontSize: '13px', color: '#1e293b' }}>
                              📄 NF-e Modelo 55
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Nota Fiscal Eletrônica de Produto
                            </div>
                          </div>
                          <div style={{
                            padding: '4px 8px',
                            backgroundColor: editingModels.includes('55') ? '#10b981' : '#ef5350',
                            color: 'white',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                          }}>
                            {editingModels.includes('55') ? '✓ Ativo' : '✕ Bloqueado'}
                          </div>
                        </div>

                        {/* Modelo 57 */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            padding: '12px',
                            backgroundColor: editingModels.includes('57') ? '#dbeafe' : '#f1f5f9',
                            borderRadius: '6px',
                            border: editingModels.includes('57') ? '2px solid #0ea5e9' : '1px solid #cbd5e1',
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
                            style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: '600', fontSize: '13px', color: '#1e293b' }}>
                              🚚 CT-e Modelo 57
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Conhecimento de Transporte Eletrônico
                            </div>
                          </div>
                          <div style={{
                            padding: '4px 8px',
                            backgroundColor: editingModels.includes('57') ? '#10b981' : '#ef5350',
                            color: 'white',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                          }}>
                            {editingModels.includes('57') ? '✓ Ativo' : '✕ Bloqueado'}
                          </div>
                        </div>

                        {/* Botões de Ação */}
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                          <button
                            onClick={handleSaveClientModels}
                            style={{
                              flex: 1,
                              padding: '10px',
                              backgroundColor: '#10b981',
                              color: 'white',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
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
                            💾 Salvar Alterações
                          </button>
                          <button
                            onClick={() => setEditingClientId(null)}
                            style={{
                              flex: 1,
                              padding: '10px',
                              backgroundColor: '#e5e7eb',
                              color: '#374151',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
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
                            ✕ Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Modo Visualização */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {/* Status Modelo 55 */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          backgroundColor: enabledModels.includes('55') ? '#dcfce7' : '#fee2e2',
                          borderRadius: '6px',
                          borderLeft: `4px solid ${enabledModels.includes('55') ? '#22c55e' : '#ef4444'}`,
                        }}>
                          <span style={{ fontSize: '16px' }}>
                            {enabledModels.includes('55') ? '✅' : '❌'}
                          </span>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '12px', fontWeight: '600', color: '#1e293b' }}>
                              Modelo 55 (NF-e)
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>
                              {enabledModels.includes('55') ? 'Habilitado para uso' : 'Bloqueado para este cliente'}
                            </div>
                          </div>
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: enabledModels.includes('55') ? '#22c55e' : '#ef4444',
                            color: 'white',
                            borderRadius: '3px',
                            fontSize: '10px',
                            fontWeight: '600',
                          }}>
                            {enabledModels.includes('55') ? 'ATIVO' : 'BLOQUEADO'}
                          </span>
                        </div>

                        {/* Status Modelo 57 */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          backgroundColor: enabledModels.includes('57') ? '#dcfce7' : '#fee2e2',
                          borderRadius: '6px',
                          borderLeft: `4px solid ${enabledModels.includes('57') ? '#22c55e' : '#ef4444'}`,
                        }}>
                          <span style={{ fontSize: '16px' }}>
                            {enabledModels.includes('57') ? '✅' : '❌'}
                          </span>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '12px', fontWeight: '600', color: '#1e293b' }}>
                              Modelo 57 (CT-e)
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>
                              {enabledModels.includes('57') ? 'Habilitado para uso' : 'Bloqueado para este cliente'}
                            </div>
                          </div>
                          <span style={{
                            padding: '3px 8px',
                            backgroundColor: enabledModels.includes('57') ? '#22c55e' : '#ef4444',
                            color: 'white',
                            borderRadius: '3px',
                            fontSize: '10px',
                            fontWeight: '600',
                          }}>
                            {enabledModels.includes('57') ? 'ATIVO' : 'BLOQUEADO'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Usuários Vinculados - SEMPRE VISÍVEL */}
                    <div style={{
                      marginTop: '12px',
                      padding: '12px',
                      backgroundColor: '#f0f4f8',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                    }}>
                      <div style={{ fontSize: '12px', fontWeight: '600', color: '#1e293b', marginBottom: '8px' }}>
                        👤 Usuários com Acesso ({users.filter(u => u.clientIds.includes(client.id)).length})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {users.filter(u => u.clientIds.includes(client.id)).length === 0 ? (
                          <div style={{ fontSize: '12px', color: '#64748b', padding: '8px', textAlign: 'center' }}>
                            Nenhum usuário vinculado
                          </div>
                        ) : (
                          users.filter(u => u.clientIds.includes(client.id)).map(user => (
                            <div key={user.uid} style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px',
                              backgroundColor: '#ffffff',
                              borderRadius: '4px',
                              fontSize: '12px',
                            }}>
                              <div>
                                <div style={{ fontWeight: '500', color: '#1e293b' }}>{user.name}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{user.email}</div>
                              </div>
                              <button
                                onClick={() => handleUnlinkClient(user.uid, client.id)}
                                style={{
                                  padding: '4px 8px',
                                  backgroundColor: '#ef4444',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                }}
                                onMouseOver={(e) => {
                                  (e.target as any).style.backgroundColor = '#dc2626';
                                }}
                                onMouseOut={(e) => {
                                  (e.target as any).style.backgroundColor = '#ef4444';
                                }}
                              >
                                🗑️ Remover
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Adicionar novo usuário */}
                      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #cbd5e1' }}>
                        <div style={{ fontSize: '12px', fontWeight: '600', color: '#1e293b', marginBottom: '6px' }}>
                          ➕ Adicionar Usuário
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '150px', overflowY: 'auto' }}>
                          {users.filter(u => u.role !== 'admin' && !u.clientIds.includes(client.id)).length === 0 ? (
                            <div style={{ fontSize: '11px', color: '#64748b', padding: '6px' }}>
                              Todos os usuários já estão vinculados
                            </div>
                          ) : (
                            users.filter(u => u.role !== 'admin' && !u.clientIds.includes(client.id)).map(user => (
                              <button
                                key={user.uid}
                                onClick={() => handleLinkClient(user.uid, client.id)}
                                style={{
                                  padding: '6px 8px',
                                  backgroundColor: '#dbeafe',
                                  color: '#1e40af',
                                  border: '1px solid #93c5fd',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: '500',
                                  textAlign: 'left',
                                  transition: 'all 0.2s',
                                }}
                                onMouseOver={(e) => {
                                  (e.target as any).style.backgroundColor = '#93c5fd';
                                }}
                                onMouseOut={(e) => {
                                  (e.target as any).style.backgroundColor = '#dbeafe';
                                }}
                              >
                                + {user.name}
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
