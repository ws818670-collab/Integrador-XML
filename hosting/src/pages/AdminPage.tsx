import { useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useAuth, useUI } from '../context';
import { SkeletonLoader } from '../components/SkeletonLoader';
import {
  createNewTenant, updateTenant, listAllClients,
  createUser, listAllUsers, linkClientToUser, unlinkClientFromUser,
  getUserProfile, listAllGroups, deleteTenantById, deleteUserById,
} from '../services/authService';
import type { Client, UserProfile } from '../types/auth';
import { GroupsManagement } from '../components/GroupsManagement';

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1px solid var(--color-border)',
  borderRadius: '6px',
  background: 'var(--color-background)',
  color: 'var(--color-foreground)',
  fontSize: '13px',
  boxSizing: 'border-box',
};

function primaryBtn(disabled: boolean): React.CSSProperties {
  return {
    padding: '8px 18px',
    background: disabled ? 'var(--color-border)' : 'var(--color-primary)',
    color: 'var(--color-primary-foreground)',
    border: 'none',
    borderRadius: '6px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '13px',
    opacity: disabled ? 0.6 : 1,
  };
}

const cancelBtn: React.CSSProperties = {
  padding: '8px 18px',
  background: 'transparent',
  color: 'var(--color-foreground-muted)',
  border: '1px solid var(--color-border)',
  borderRadius: '6px',
  cursor: 'pointer',
  fontSize: '13px',
};

export function AdminPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { userProfile } = useAuth();
  const { showToast } = useUI();

  const currentTab = new URLSearchParams(location.search).get('tab') ?? 'tenants';

  // Tenants list state
  const [tenants, setTenants] = useState<Client[]>([]);
  const [isLoadingTenants, setIsLoadingTenants] = useState(true);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', cnpj: '', description: '' });
  const [isCreating, setIsCreating] = useState(false);

  // Edit form state
  const [editingTenant, setEditingTenant] = useState<Client | null>(null);
  const [editForm, setEditForm] = useState({ name: '', cnpj: '', description: '' });
  const [isUpdating, setIsUpdating] = useState(false);

  // Delete tenant state
  const [deletingTenant, setDeletingTenant] = useState<Client | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Delete user state
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  // Users state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [showUserCreateForm, setShowUserCreateForm] = useState(false);
  const [userCreateForm, setUserCreateForm] = useState({ name: '', email: '', password: '' });
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  // Rastreia operações link/unlink em andamento: chave = `${userId}:${tenantId}`
  const [linkingKeys, setLinkingKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (currentTab !== 'users') return;
    let cancelled = false;
    async function loadUsers() {
      setIsLoadingUsers(true);
      try {
        const [loaded, loadedGroups] = await Promise.all([listAllUsers(), listAllGroups()]);
        if (!cancelled) {
          setUsers(loaded);
          setGroups(loadedGroups.map(g => ({ id: g.id, name: g.name })));
        }
      } catch (error) {
        if (!cancelled) {
          const msg = error instanceof Error ? error.message : 'Erro desconhecido';
          showToast(`Erro ao carregar usuários: ${msg}`, 'error');
        }
      } finally {
        if (!cancelled) setIsLoadingUsers(false);
      }
    }
    loadUsers();
    return () => { cancelled = true; };
  }, [currentTab, showToast]);

  useEffect(() => {
    let cancelled = false;
    async function loadTenants() {
      setIsLoadingTenants(true);
      try {
        const clients = await listAllClients();
        if (!cancelled) setTenants(clients);
      } catch (error) {
        if (!cancelled) {
          const msg = error instanceof Error ? error.message : 'Erro desconhecido';
          showToast(`Erro ao carregar tenants: ${msg}`, 'error');
        }
      } finally {
        if (!cancelled) setIsLoadingTenants(false);
      }
    }
    loadTenants();
    return () => { cancelled = true; };
  }, [showToast]);

  if (userProfile?.role !== 'admin') {
    return (
      <div style={{ padding: '20px', color: 'var(--color-status-rejected)' }}>
        <h1>Acesso Negado</h1>
        <p>Apenas administradores podem acessar este painel.</p>
        <button onClick={() => navigate('/dashboard')} style={primaryBtn(false)}>Voltar</button>
      </div>
    );
  }

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const result = await createNewTenant({
        name: createForm.name,
        cnpj: createForm.cnpj || undefined,
        description: createForm.description || undefined,
        enabledModels: ['55', '57'],
      });
      showToast(result.message, 'success');
      const newTenant: Client = {
        id: result.tenantId,
        name: createForm.name,
        cnpj: createForm.cnpj || undefined,
        description: createForm.description || undefined,
        createdBy: userProfile!.uid,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setTenants(prev => [...prev, newTenant]);
      setCreateForm({ name: '', cnpj: '', description: '' });
      setShowCreateForm(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao criar tenant: ${msg}`, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartEdit = (tenant: Client) => {
    setEditingTenant(tenant);
    setEditForm({
      name: tenant.name,
      cnpj: tenant.cnpj ?? '',
      description: tenant.description ?? '',
    });
  };

  const handleCancelEdit = () => {
    setEditingTenant(null);
    setEditForm({ name: '', cnpj: '', description: '' });
  };

  const handleUpdateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    const tenantId = editingTenant.id;
    const capturedForm = { ...editForm };
    setIsUpdating(true);
    try {
      const result = await updateTenant({
        tenantId,
        name: capturedForm.name || undefined,
        cnpj: capturedForm.cnpj || undefined,
        description: capturedForm.description || undefined,
      });
      showToast(result.message, 'success');
      setTenants(prev => prev.map(t =>
        t.id === tenantId
          ? { ...t, name: capturedForm.name, cnpj: capturedForm.cnpj || undefined, description: capturedForm.description || undefined, updatedAt: new Date() }
          : t
      ));
      handleCancelEdit();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao atualizar tenant: ${msg}`, 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteTenant = async () => {
    if (!deletingTenant) return;
    if (deleteConfirmName.trim() !== deletingTenant.name) return;
    setIsDeleting(true);
    try {
      const result = await deleteTenantById(deletingTenant.id);
      showToast(`Tenant "${result.tenantName}" excluído com sucesso`, 'success');
      setTenants(prev => prev.filter(t => t.id !== deletingTenant.id));
      setDeletingTenant(null);
      setDeleteConfirmName('');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao excluir tenant: ${msg}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setIsDeletingUser(true);
    try {
      const result = await deleteUserById(deletingUser.uid);
      showToast(`Usuário "${result.deletedEmail}" excluído com sucesso`, 'success');
      setUsers(prev => prev.filter(u => u.uid !== deletingUser.uid));
      setDeletingUser(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao excluir usuário: ${msg}`, 'error');
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const { name, email, password } = userCreateForm;
    setIsCreatingUser(true);
    try {
      const result = await createUser(email, password, name, 'user');
      showToast(`Usuário ${name} criado com sucesso`, 'success');
      const newUser: UserProfile = {
        uid: result.uid,
        email,
        name,
        role: 'user',
        groupIds: [],
        clientIds: [],
        allowedClientIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setUsers(prev => [...prev, newUser]);
      setUserCreateForm({ name: '', email: '', password: '' });
      setShowUserCreateForm(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao criar usuário: ${msg}`, 'error');
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleLinkTenant = async (userId: string, tenantId: string) => {
    const key = `${userId}:${tenantId}`;
    if (linkingKeys.has(key)) return;
    setLinkingKeys(prev => new Set(prev).add(key));
    try {
      await linkClientToUser(userId, tenantId);
      // Recarregar do Firestore para refletir allowedClientIds correto (inclui acesso via grupos)
      const updated = await getUserProfile(userId);
      if (updated) setUsers(prev => prev.map(u => u.uid === userId
        ? { ...updated, clientIds: updated.clientIds ?? [], groupIds: updated.groupIds ?? [] }
        : u));
      showToast('Acesso ao tenant vinculado', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao vincular tenant: ${msg}`, 'error');
    } finally {
      setLinkingKeys(prev => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  const handleUnlinkTenant = async (userId: string, tenantId: string) => {
    const key = `${userId}:${tenantId}`;
    if (linkingKeys.has(key)) return;
    setLinkingKeys(prev => new Set(prev).add(key));
    try {
      await unlinkClientFromUser(userId, tenantId);
      // Recarregar do Firestore para refletir allowedClientIds correto (inclui acesso via grupos)
      const updated = await getUserProfile(userId);
      if (updated) setUsers(prev => prev.map(u => u.uid === userId
        ? { ...updated, clientIds: updated.clientIds ?? [], groupIds: updated.groupIds ?? [] }
        : u));
      showToast('Acesso ao tenant removido', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      showToast(`Erro ao remover tenant: ${msg}`, 'error');
    } finally {
      setLinkingKeys(prev => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  function formatDate(d: unknown): string {
    const date = d instanceof Date ? d : new Date(d as string);
    return date.toLocaleDateString('pt-BR');
  }

  const renderTenantsTab = () => (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '17px', margin: 0 }}>Tenants</h2>
        {!showCreateForm && (
          <button onClick={() => setShowCreateForm(true)} style={primaryBtn(false)}>
            + Novo Tenant
          </button>
        )}
      </div>

      {showCreateForm && (
        <div style={{
          background: 'var(--color-background-raised)',
          border: '1px solid var(--color-border)',
          borderRadius: '8px',
          padding: '18px',
          marginBottom: '20px',
        }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '14px' }}>Novo Tenant</h3>
          <form onSubmit={handleCreateTenant}>
            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>
                Nome da Empresa *
              </label>
              <input
                type="text"
                placeholder="Ex: Acme Inc."
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                required
                style={inputStyle}
              />
            </div>
            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>
                CNPJ (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: 12.345.678/0001-90"
                value={createForm.cnpj}
                onChange={(e) => setCreateForm({ ...createForm, cnpj: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>
                Descrição (opcional)
              </label>
              <textarea
                placeholder="Descrição adicional do tenant..."
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                style={{ ...inputStyle, minHeight: '64px', resize: 'vertical', fontFamily: 'inherit' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="submit"
                disabled={isCreating || !createForm.name.trim()}
                style={primaryBtn(isCreating || !createForm.name.trim())}
              >
                {isCreating ? 'Criando...' : 'Criar Tenant'}
              </button>
              <button
                type="button"
                onClick={() => { setShowCreateForm(false); setCreateForm({ name: '', cnpj: '', description: '' }); }}
                style={cancelBtn}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {isLoadingTenants ? (
        <SkeletonLoader type="list" count={5} />
      ) : tenants.length === 0 ? (
        <div style={{
          border: '1px solid var(--color-border)',
          borderRadius: '8px',
          padding: '40px',
          textAlign: 'center',
          color: 'var(--color-foreground-muted)',
        }}>
          <p style={{ margin: '0 0 6px 0' }}>Nenhum tenant cadastrado</p>
          <p style={{ margin: '0 0 14px 0', fontSize: '12px' }}>Clique em "+ Novo Tenant" para adicionar o primeiro.</p>
          <button onClick={() => setShowCreateForm(true)} style={primaryBtn(false)}>+ Criar primeiro tenant</button>
        </div>
      ) : (
        <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflow: 'hidden' }}>
          {tenants.map((tenant, index) => (
            <div key={tenant.id} style={{ borderTop: index > 0 ? '1px solid var(--color-border)' : undefined }}>
              {editingTenant?.id === tenant.id ? (
                <div style={{ padding: '16px', background: 'var(--color-background-sunken)' }}>
                  <form onSubmit={handleUpdateTenant}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>Nome *</label>
                        <input
                          type="text"
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          required
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>CNPJ</label>
                        <input
                          type="text"
                          value={editForm.cnpj}
                          onChange={(e) => setEditForm({ ...editForm, cnpj: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                    </div>
                    <div style={{ marginBottom: '12px' }}>
                      <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>Descrição</label>
                      <textarea
                        value={editForm.description}
                        onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                        style={{ ...inputStyle, minHeight: '56px', resize: 'vertical', fontFamily: 'inherit' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="submit"
                        disabled={isUpdating || !editForm.name.trim()}
                        style={primaryBtn(isUpdating || !editForm.name.trim())}
                      >
                        {isUpdating ? 'Salvando...' : 'Salvar'}
                      </button>
                      <button type="button" onClick={handleCancelEdit} style={cancelBtn}>
                        Cancelar
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 16px',
                  background: 'var(--color-background-raised)',
                }}>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '14px' }}>{tenant.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-foreground-muted)', marginTop: '3px' }}>
                      {tenant.cnpj ? `CNPJ: ${tenant.cnpj}` : 'Sem CNPJ'}
                      {' · '}
                      Criado em {formatDate(tenant.createdAt)}
                    </div>
                    {tenant.description && (
                      <div style={{ fontSize: '12px', color: 'var(--color-foreground-muted)', marginTop: '2px' }}>
                        {tenant.description}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    <button
                      onClick={() => handleStartEdit(tenant)}
                      style={{
                        padding: '6px 14px',
                        background: 'transparent',
                        color: 'var(--color-primary)',
                        border: '1px solid var(--color-primary)',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '13px',
                      }}
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => { setDeletingTenant(tenant); setDeleteConfirmName(''); }}
                      style={{
                        padding: '6px 14px',
                        background: 'transparent',
                        color: 'var(--color-status-rejected)',
                        border: '1px solid var(--color-status-rejected)',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '13px',
                      }}
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal de confirmação de exclusão */}
      {deletingTenant && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: 'var(--color-background-raised)',
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            padding: '28px',
            maxWidth: '440px',
            width: '90%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.24)',
          }}>
            <h3 style={{ margin: '0 0 8px 0', color: 'var(--color-status-rejected)', fontSize: '16px' }}>
              Excluir tenant permanentemente
            </h3>
            <p style={{ margin: '0 0 6px 0', fontSize: '13px', color: 'var(--color-foreground)' }}>
              Isso vai apagar <strong>todos os dados</strong> de <strong>{deletingTenant.name}</strong>:
            </p>
            <ul style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--color-foreground-muted)', paddingLeft: '20px' }}>
              <li>Logs de integração</li>
              <li>Estados de integração</li>
              <li>Estatísticas de consumo</li>
              <li>Credenciais e regras fiscais</li>
              <li>Arquivos XML no Storage</li>
            </ul>
            <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: 'var(--color-foreground)' }}>
              Digite o nome do tenant para confirmar:
              <br />
              <strong>{deletingTenant.name}</strong>
            </p>
            <input
              type="text"
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder={deletingTenant.name}
              style={{ ...inputStyle, marginBottom: '16px' }}
              autoFocus
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => { setDeletingTenant(null); setDeleteConfirmName(''); }}
                disabled={isDeleting}
                style={cancelBtn}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteTenant}
                disabled={isDeleting || deleteConfirmName.trim() !== deletingTenant.name}
                style={{
                  ...primaryBtn(isDeleting || deleteConfirmName.trim() !== deletingTenant.name),
                  background: isDeleting || deleteConfirmName.trim() !== deletingTenant.name
                    ? 'var(--color-border)'
                    : 'var(--color-status-rejected)',
                }}
              >
                {isDeleting ? 'Excluindo...' : 'Excluir permanentemente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderUsersTab = () => (
    <div>
      {/* ── Usuários ─────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '17px', margin: 0 }}>Usuários</h2>
        {!showUserCreateForm && (
          <button onClick={() => setShowUserCreateForm(true)} style={primaryBtn(false)}>
            + Novo Usuário
          </button>
        )}
      </div>

      {showUserCreateForm && (
        <div style={{
          background: 'var(--color-background-raised)',
          border: '1px solid var(--color-border)',
          borderRadius: '8px',
          padding: '18px',
          marginBottom: '20px',
        }}>
          <h3 style={{ margin: '0 0 14px 0', fontSize: '14px' }}>Novo Usuário</h3>
          <form onSubmit={handleCreateUser}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>Nome *</label>
                <input
                  type="text"
                  placeholder="Ex: João Silva"
                  value={userCreateForm.name}
                  onChange={(e) => setUserCreateForm({ ...userCreateForm, name: e.target.value })}
                  required
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>Email *</label>
                <input
                  type="email"
                  placeholder="Ex: joao@empresa.com"
                  value={userCreateForm.email}
                  onChange={(e) => setUserCreateForm({ ...userCreateForm, email: e.target.value })}
                  required
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', fontWeight: 500 }}>Senha *</label>
                <input
                  type="password"
                  placeholder="Mínimo 6 caracteres"
                  value={userCreateForm.password}
                  onChange={(e) => setUserCreateForm({ ...userCreateForm, password: e.target.value })}
                  required
                  minLength={6}
                  style={inputStyle}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="submit"
                disabled={isCreatingUser || !userCreateForm.name.trim() || !userCreateForm.email.trim() || userCreateForm.password.length < 6}
                style={primaryBtn(isCreatingUser || !userCreateForm.name.trim() || !userCreateForm.email.trim() || userCreateForm.password.length < 6)}
              >
                {isCreatingUser ? 'Criando...' : 'Criar Usuário'}
              </button>
              <button
                type="button"
                onClick={() => { setShowUserCreateForm(false); setUserCreateForm({ name: '', email: '', password: '' }); }}
                style={cancelBtn}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {isLoadingUsers ? (
        <SkeletonLoader type="list" count={5} />
      ) : users.length === 0 ? (
        <div style={{
          border: '1px solid var(--color-border)',
          borderRadius: '8px',
          padding: '40px',
          textAlign: 'center',
          color: 'var(--color-foreground-muted)',
        }}>
          <p style={{ margin: '0 0 6px 0' }}>Nenhum usuário cadastrado</p>
          <p style={{ margin: '0 0 14px 0', fontSize: '12px' }}>Clique em "+ Novo Usuário" para adicionar o primeiro.</p>
          <button onClick={() => setShowUserCreateForm(true)} style={primaryBtn(false)}>+ Criar primeiro usuário</button>
        </div>
      ) : (
        <div style={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflow: 'hidden', marginBottom: '32px' }}>
          {users.filter(u => u.role !== 'admin').map((user, index) => (
            <div key={user.uid} style={{ borderTop: index > 0 ? '1px solid var(--color-border)' : undefined }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '14px 16px',
                background: 'var(--color-background-raised)',
              }}>
                <div>
                  <div style={{ fontWeight: 500, fontSize: '14px' }}>{user.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--color-foreground-muted)', marginTop: '3px' }}>
                    {user.email}
                    {' · '}
                    {user.clientIds.length === 0
                      ? 'Sem tenants'
                      : user.clientIds.map(id => tenants.find(t => t.id === id)?.name ?? id).join(', ')}
                    {user.groupIds.length > 0 && (
                      <>
                        {' · Grupos: '}
                        {user.groupIds.map(id => groups.find(g => g.id === id)?.name ?? id).join(', ')}
                      </>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                  <button
                    onClick={() => setExpandedUserId(expandedUserId === user.uid ? null : user.uid)}
                    style={{
                      padding: '6px 14px',
                      background: 'transparent',
                      color: 'var(--color-primary)',
                      border: '1px solid var(--color-primary)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '13px',
                    }}
                  >
                    {expandedUserId === user.uid ? 'Fechar' : 'Acessos'}
                  </button>
                  <button
                    onClick={() => setDeletingUser(user)}
                    style={{
                      padding: '6px 14px',
                      background: 'transparent',
                      color: 'var(--color-status-rejected)',
                      border: '1px solid var(--color-status-rejected)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '13px',
                    }}
                  >
                    Excluir
                  </button>
                </div>
              </div>

              {expandedUserId === user.uid && (
                <div style={{ padding: '14px 16px', background: 'var(--color-background-sunken)', borderTop: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: '12px', fontWeight: 500, marginBottom: '10px' }}>Tenants com acesso direto</div>
                  {isLoadingTenants ? (
                    <SkeletonLoader type="list" count={3} />
                  ) : tenants.length === 0 ? (
                    <p style={{ fontSize: '12px', color: 'var(--color-foreground-muted)', margin: 0 }}>Nenhum tenant disponível</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {tenants.map(tenant => {
                        const linked = user.clientIds.includes(tenant.id);
                        const busy = linkingKeys.has(`${user.uid}:${tenant.id}`);
                        return (
                          <div key={tenant.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '6px', background: linked ? 'var(--color-background-raised)' : 'transparent', border: '1px solid var(--color-border)' }}>
                            <span style={{ fontSize: '13px' }}>{tenant.name}</span>
                            <button
                              disabled={busy}
                              onClick={() => linked ? handleUnlinkTenant(user.uid, tenant.id) : handleLinkTenant(user.uid, tenant.id)}
                              style={{
                                padding: '4px 12px',
                                fontSize: '12px',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: busy ? 'not-allowed' : 'pointer',
                                opacity: busy ? 0.6 : 1,
                                background: linked ? 'var(--color-status-rejected)' : 'var(--color-primary)',
                                color: 'var(--color-primary-foreground)',
                              }}
                            >
                              {busy ? '...' : linked ? 'Remover' : 'Vincular'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Grupos de Acesso ──────────────────────────────────── */}
      <div style={{ marginTop: '8px' }}>
        <h2 style={{ fontSize: '17px', marginBottom: '16px' }}>Grupos de Acesso</h2>
        <GroupsManagement
          users={users}
          clients={tenants}
          onRefresh={async () => {
            const loaded = await listAllUsers();
            setUsers(loaded);
          }}
        />
      </div>

      {/* Modal de confirmação de exclusão de usuário */}
      {deletingUser && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: 'var(--color-background-raised)',
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            padding: '28px',
            maxWidth: '400px',
            width: '90%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.24)',
          }}>
            <h3 style={{ margin: '0 0 8px 0', color: 'var(--color-status-rejected)', fontSize: '16px' }}>
              Excluir usuário
            </h3>
            <p style={{ margin: '0 0 6px 0', fontSize: '13px' }}>
              Tem certeza que deseja excluir <strong>{deletingUser.name}</strong>?
            </p>
            <p style={{ margin: '0 0 20px 0', fontSize: '12px', color: 'var(--color-foreground-muted)' }}>
              {deletingUser.email}
              <br />
              A conta de acesso será removida permanentemente e o usuário não poderá mais fazer login.
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                disabled={isDeletingUser}
                style={cancelBtn}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={isDeletingUser}
                style={{
                  ...primaryBtn(isDeletingUser),
                  background: isDeletingUser ? 'var(--color-border)' : 'var(--color-status-rejected)',
                }}
              >
                {isDeletingUser ? 'Excluindo...' : 'Excluir usuário'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '20px', marginBottom: '4px' }}>Área Administrativa</h1>
      <p style={{ color: 'var(--color-foreground-muted)', marginBottom: '24px', fontSize: '13px' }}>
        Gestão de tenants, usuários e acessos
      </p>

      {currentTab === 'users' ? renderUsersTab() : renderTenantsTab()}

      <div style={{ marginTop: '32px' }}>
        <button onClick={() => navigate('/dashboard')} style={primaryBtn(false)}>
          ← Voltar para Operacional
        </button>
      </div>
    </div>
  );
}
