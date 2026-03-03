/**
 * Gerenciamento de Grupos
 * Arquivo: hosting/src/components/GroupsManagement.tsx
 * Componente para criar, editar e deletar grupos
 */

import { useState, useEffect } from 'react';
import {
  listAllGroups,
  listAllUsers,
  listAllClients,
  createGroup,
  updateGroup,
  deleteGroup,
  addUserToGroup,
  removeUserFromGroup,
  addClientToGroup,
  removeClientFromGroup,
} from '../services/authService';
import type { UserProfile } from '../types/auth';
import '../styles/groups-management.css';

interface GroupUI {
  id: string;
  name: string;
  description?: string;
  clientIds: string[];
  userIds: string[];
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

interface Client {
  id: string;
  name: string;
  cnpj?: string;
  description?: string;
}

interface GroupsManagementProps {
  users: UserProfile[];
  clients: Client[];
  onRefresh?: () => void;
}

export function GroupsManagement({ users, clients, onRefresh }: GroupsManagementProps) {
  const [groups, setGroups] = useState<GroupUI[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [newGroupForm, setNewGroupForm] = useState({
    name: '',
    description: '',
  });

  // Formulário para editar grupo (selecionar usuários e clientes)
  const [editingUserIds, setEditingUserIds] = useState<string[]>([]);
  const [editingClientIds, setEditingClientIds] = useState<string[]>([]);

  useEffect(() => {
    loadGroups();
  }, []);

  const loadGroups = async () => {
    try {
      setIsLoading(true);
      setError('');
      const loadedGroups = await listAllGroups();
      setGroups(loadedGroups as GroupUI[]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar grupos';
      setError(message);
      console.error('Erro ao carregar grupos:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!newGroupForm.name.trim()) {
      setError('Nome do grupo é obrigatório');
      return;
    }

    try {
      setIsCreatingGroup(true);
      await createGroup(
        newGroupForm.name,
        newGroupForm.description || undefined,
        [],
        []
      );
      setSuccess('✅ Grupo criado com sucesso!');
      setNewGroupForm({ name: '', description: '' });
      await loadGroups();
      if (onRefresh) onRefresh();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao criar grupo';
      setError(message);
      console.error('Erro ao criar grupo:', err);
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleEditGroup = (group: GroupUI) => {
    setEditingGroupId(group.id);
    setEditingUserIds(group.userIds);
    setEditingClientIds(group.clientIds);
  };

  const handleSaveGroup = async (groupId: string) => {
    setError('');
    setSuccess('');

    try {
      const currentGroup = groups.find((g) => g.id === groupId);
      if (!currentGroup) return;

      // Adicionar/remover usuários
      const usersToAdd = editingUserIds.filter((uid) => !currentGroup.userIds.includes(uid));
      const usersToRemove = currentGroup.userIds.filter((uid) => !editingUserIds.includes(uid));

      for (const userId of usersToAdd) {
        await addUserToGroup(userId, groupId);
      }
      for (const userId of usersToRemove) {
        await removeUserFromGroup(userId, groupId);
      }

      // Adicionar/remover clientes
      const clientsToAdd = editingClientIds.filter((cid) => !currentGroup.clientIds.includes(cid));
      const clientsToRemove = currentGroup.clientIds.filter((cid) => !editingClientIds.includes(cid));

      for (const clientId of clientsToAdd) {
        await addClientToGroup(clientId, groupId);
      }
      for (const clientId of clientsToRemove) {
        await removeClientFromGroup(clientId, groupId);
      }

      setSuccess('✅ Grupo atualizado com sucesso!');
      setEditingGroupId(null);
      await loadGroups();
      if (onRefresh) onRefresh();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar grupo';
      setError(message);
      console.error('Erro ao atualizar grupo:', err);
    }
  };

  const handleDeleteGroup = async (groupId: string, groupName: string) => {
    if (!confirm(`Deseja deletar o grupo "${groupName}"? Esta ação não pode ser desfeita.`)) {
      return;
    }

    setError('');
    setSuccess('');

    try {
      await deleteGroup(groupId);
      setSuccess('✅ Grupo deletado com sucesso!');
      await loadGroups();
      if (onRefresh) onRefresh();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao deletar grupo';
      setError(message);
      console.error('Erro ao deletar grupo:', err);
    }
  };

  if (isLoading) {
    return <div className="groups-management loading">⏳ Carregando grupos...</div>;
  }

  return (
    <div className="groups-management">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Formulário de Novo Grupo */}
      {!isCreatingGroup ? (
        <button
          className="btn btn-primary btn-lg"
          onClick={() => {
            setIsCreatingGroup(true);
            setNewGroupForm({ name: '', description: '' });
          }}
          style={{ marginBottom: '24px', width: '100%' }}
        >
          ➕ Novo Grupo
        </button>
      ) : (
        <div className="form-card">
          <h3>Criar Novo Grupo</h3>
          <form onSubmit={handleCreateGroup}>
            <div className="form-group">
              <label htmlFor="group-name">Nome do Grupo *</label>
              <input
                id="group-name"
                type="text"
                placeholder="Digite o nome do grupo"
                value={newGroupForm.name}
                onChange={(e) =>
                  setNewGroupForm({ ...newGroupForm, name: e.target.value })
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="group-description">Descrição</label>
              <textarea
                id="group-description"
                placeholder="Descrição opcional do grupo"
                value={newGroupForm.description}
                onChange={(e) =>
                  setNewGroupForm({ ...newGroupForm, description: e.target.value })
                }
                rows={3}
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={isLoading}>
                ✔️ Criar Grupo
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setIsCreatingGroup(false);
                  setNewGroupForm({ name: '', description: '' });
                }}
              >
                ✕ Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tabela de Grupos */}
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Clientes</th>
              <th>Usuários</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-state">
                  Nenhum grupo criado. Crie um novo grupo para começar.
                </td>
              </tr>
            ) : (
              groups.map((group) => (
                <tr key={group.id}>
                  <td className="group-name">
                    <strong>{group.name}</strong>
                    {group.description && (
                      <small className="description">{group.description}</small>
                    )}
                  </td>
                  <td>
                    <span className="badge">{group.clientIds.length} cliente(s)</span>
                  </td>
                  <td>
                    <span className="badge">{group.userIds.length} usuário(s)</span>
                  </td>
                  <td className="actions">
                    <button
                      className="btn btn-icon btn-edit"
                      title="Editar grupo"
                      onClick={() => handleEditGroup(group)}
                    >
                      ✏️
                    </button>
                    <button
                      className="btn btn-icon btn-delete"
                      title="Deletar grupo"
                      onClick={() => handleDeleteGroup(group.id, group.name)}
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Edição */}
      {editingGroupId && (
        <div className="modal-overlay" onClick={() => setEditingGroupId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Editar Grupo</h3>

            <div className="edit-container">
              {/* Coluna esquerda: Clientes */}
              <div className="edit-column">
                <h4>📁 Clientes com Acesso</h4>
                <div className="checkbox-list">
                  {clients.length === 0 ? (
                    <p className="no-items">Nenhum cliente disponível</p>
                  ) : (
                    clients.map((client) => (
                      <label key={client.id} className="checkbox-item">
                        <input
                          type="checkbox"
                          checked={editingClientIds.includes(client.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingClientIds([...editingClientIds, client.id]);
                            } else {
                              setEditingClientIds(
                                editingClientIds.filter((id) => id !== client.id)
                              );
                            }
                          }}
                        />
                        <span>{client.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Coluna direita: Usuários */}
              <div className="edit-column">
                <h4>👥 Usuários do Grupo</h4>
                <div className="checkbox-list">
                  {users.length === 0 ? (
                    <p className="no-items">Nenhum usuário disponível</p>
                  ) : (
                    users.map((user) => (
                      <label key={user.uid} className="checkbox-item">
                        <input
                          type="checkbox"
                          checked={editingUserIds.includes(user.uid)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingUserIds([...editingUserIds, user.uid]);
                            } else {
                              setEditingUserIds(
                                editingUserIds.filter((id) => id !== user.uid)
                              );
                            }
                          }}
                        />
                        <span>{user.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Botões de ação */}
            <div className="modal-actions">
              <button
                className="btn btn-primary"
                onClick={() => handleSaveGroup(editingGroupId)}
              >
                💾 Atualizar
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setEditingGroupId(null)}
              >
                ✕ Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
