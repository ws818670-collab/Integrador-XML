import { useState, useEffect } from "react";
import { db } from "../firebase";
import { collection, doc, getDocs, addDoc, updateDoc, deleteDoc, getDoc } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";
import { Users, Building2, Plus, Edit, Trash2, Mail, KeyRound, Save, X, Shield } from "lucide-react";

interface Grupo {
  id: string;
  nome: string;
  clientes: string[];
  usuarios: string[];
}

interface Cliente {
  id: string;
  nome: string;
  cnpj: string;
  produtos: string[]; // IDs dos produtos disponíveis
}

interface Usuario {
  email: string;
  nome: string;
  role: "admin" | "user";
  grupos: string[];
}

export default function GestaoGrupos() {
  const { isAdmin, adminCreateUser } = useAuth();
  const [activeTab, setActiveTab] = useState<"usuarios" | "clientes" | "grupos">("usuarios");
  
  // Estados gerais
  const [loading, setLoading] = useState(true);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [produtos, setProdutos] = useState<Array<{ id: string; nome: string }>>([]);

  // Usuários
  const [showUserForm, setShowUserForm] = useState(false);
  const [userForm, setUserForm] = useState({ email: "", nome: "", senha: "", gruposIds: [] as string[] });
  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  // Clientes
  const [showClientForm, setShowClientForm] = useState(false);
  const [clientForm, setClientForm] = useState({ nome: "", cnpj: "", produtosIds: [] as string[] });
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);

  // Grupos
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [groupForm, setGroupForm] = useState({ nome: "", clientesIds: [] as string[], usuariosEmails: [] as string[] });
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    loadAll();
  }, [isAdmin]);

  async function loadAll() {
    setLoading(true);
    try {
      const [usersSnap, clientesSnap, gruposSnap, produtosSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "clientes")),
        getDocs(collection(db, "grupos")),
        getDocs(collection(db, "produtos"))
      ]);

      setUsuarios(usersSnap.docs.map(d => ({ email: d.id, ...(d.data() as any) })));
      setClientes(clientesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).sort((a, b) => a.nome.localeCompare(b.nome)));
      setGrupos(gruposSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
      setProdutos(produtosSnap.docs.map(d => ({ id: d.id, nome: (d.data() as any).nome })).sort((a, b) => a.nome.localeCompare(b.nome)));
    } finally {
      setLoading(false);
    }
  }

  // ===== USUÁRIOS =====
  async function handleSaveUser() {
    if (!userForm.email || !userForm.nome) {
      alert("Email e nome são obrigatórios");
      return;
    }
    
    if (editingUserEmail) {
      // Modo edição - atualizar dados do usuário
      if (userForm.senha && userForm.senha.length < 6) {
        alert("A senha deve ter pelo menos 6 caracteres");
        return;
      }

      setSavingUser(true);
      try {
        const userRef = doc(db, "users", editingUserEmail);
        const updates: any = { nome: userForm.nome };
        
        // Se informou nova senha, atualizar
        if (userForm.senha) {
          const encoder = new TextEncoder();
          const data = encoder.encode(userForm.senha);
          const digest = await crypto.subtle.digest("SHA-256", data);
          const bytes = Array.from(new Uint8Array(digest));
          updates.passwordHash = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
        }
        
        await updateDoc(userRef, updates);
        setUserForm({ email: "", nome: "", senha: "", gruposIds: [] });
        setEditingUserEmail(null);
        setShowUserForm(false);
        await loadAll();
        alert("Usuário atualizado com sucesso!");
      } catch (error: any) {
        alert(error.message || "Erro ao atualizar usuário");
      } finally {
        setSavingUser(false);
      }
    } else {
      // Modo criação
      if (!userForm.senha) {
        alert("Senha é obrigatória para novos usuários");
        return;
      }
      if (userForm.senha.length < 6) {
        alert("A senha deve ter pelo menos 6 caracteres");
        return;
      }

      setSavingUser(true);
      try {
        const normalizedEmail = userForm.email.toLowerCase().trim();
        await adminCreateUser(normalizedEmail, userForm.senha, userForm.gruposIds);
        
        // Atualizar os grupos para incluir o usuário na lista de usuários
        for (const grupoId of userForm.gruposIds) {
          const grupoRef = doc(db, "grupos", grupoId);
          const grupoSnap = await getDoc(grupoRef);
          if (grupoSnap.exists()) {
            const grupoData = grupoSnap.data();
            const usuariosAtuais = grupoData.usuarios || [];
            if (!usuariosAtuais.includes(normalizedEmail)) {
              await updateDoc(grupoRef, {
                usuarios: [...usuariosAtuais, normalizedEmail]
              });
            }
          }
        }
        
        setUserForm({ email: "", nome: "", senha: "", gruposIds: [] });
        setShowUserForm(false);
        await loadAll();
        alert("Usuário criado com sucesso!");
      } catch (error: any) {
        alert(error.message || "Erro ao criar usuário");
      } finally {
        setSavingUser(false);
      }
    }
  }

  function handleEditUser(usuario: Usuario) {
    setEditingUserEmail(usuario.email);
    setUserForm({ 
      email: usuario.email, 
      nome: usuario.nome, 
      senha: "", // Senha vazia - só altera se preencher
      gruposIds: [] 
    });
    setShowUserForm(true);
  }

  async function handleDeleteUser(email: string) {
    if (!confirm(`Deseja realmente excluir o usuário ${email}?`)) return;
    try {
      // 1. Remover usuário de todos os grupos onde está vinculado
      const gruposSnap = await getDocs(collection(db, "grupos"));
      for (const grupoDoc of gruposSnap.docs) {
        const grupoData = grupoDoc.data();
        const usuarios = grupoData.usuarios || [];
        const usuariosAtualizados = usuarios.filter((u: string) => u.toLowerCase().trim() !== email.toLowerCase().trim());
        
        if (usuariosAtualizados.length !== usuarios.length) {
          // Se mudou, atualizar
          await updateDoc(doc(db, "grupos", grupoDoc.id), {
            usuarios: usuariosAtualizados
          });
        }
      }
      
      // 2. Excluir o documento do usuário
      await deleteDoc(doc(db, "users", email));
      
      alert(`Usuário ${email} excluído com sucesso!`);
      await loadAll();
    } catch (error) {
      console.error("Erro ao excluir usuário:", error);
      alert("Erro ao excluir usuário");
    }
  }

  // ===== CLIENTES =====
  async function handleSaveClient() {
    if (!clientForm.nome.trim()) {
      alert("Nome do cliente é obrigatório");
      return;
    }

    setSavingClient(true);
    try {
      const payload = { 
        nome: clientForm.nome.trim(), 
        cnpj: clientForm.cnpj.trim(),
        produtos: clientForm.produtosIds
      };
      
      if (editingClientId) {
        await updateDoc(doc(db, "clientes", editingClientId), payload);
      } else {
        await addDoc(collection(db, "clientes"), payload);
      }
      
      setClientForm({ nome: "", cnpj: "", produtosIds: [] });
      setEditingClientId(null);
      setShowClientForm(false);
      await loadAll();
    } catch (error) {
      alert("Erro ao salvar cliente");
    } finally {
      setSavingClient(false);
    }
  }

  function handleEditClient(cliente: Cliente) {
    setEditingClientId(cliente.id);
    setClientForm({ 
      nome: cliente.nome, 
      cnpj: cliente.cnpj,
      produtosIds: cliente.produtos || []
    });
    setShowClientForm(true);
  }

  async function handleDeleteClient(id: string) {
    if (!confirm("Deseja realmente excluir este cliente?")) return;
    try {
      await deleteDoc(doc(db, "clientes", id));
      await loadAll();
    } catch (error) {
      alert("Erro ao excluir cliente");
    }
  }

  // ===== GRUPOS =====
  async function handleSaveGroup() {
    if (!groupForm.nome.trim()) {
      alert("Nome do grupo é obrigatório");
      return;
    }

    setSavingGroup(true);
    try {
      const payload = {
        nome: groupForm.nome.trim(),
        clientes: groupForm.clientesIds,
        usuarios: groupForm.usuariosEmails,
        cnpjs: [],
        createdAt: new Date()
      };

      let grupoId: string;
      if (editingGroupId) {
        await updateDoc(doc(db, "grupos", editingGroupId), payload);
        grupoId = editingGroupId;
      } else {
        const docRef = await addDoc(collection(db, "grupos"), payload);
        grupoId = docRef.id;
      }

      // Sincronizar usuários: atualizar campo grupos[] em cada usuário
      const usuariosNormalizados = groupForm.usuariosEmails.map(e => e.toLowerCase().trim());
      
      for (const userEmail of usuariosNormalizados) {
        const userRef = doc(db, "users", userEmail);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
          const userData = userSnap.data();
          const gruposAtuais = userData.grupos || [];
          
          // Adicionar este grupo se ainda não estiver na lista
          if (!gruposAtuais.includes(grupoId)) {
            await updateDoc(userRef, {
              grupos: [...gruposAtuais, grupoId]
            });
          }
        }
      }
      
      // Remover usuários que foram removidos do grupo
      if (editingGroupId) {
        const grupoAntigo = grupos.find(g => g.id === editingGroupId);
        if (grupoAntigo) {
          const usuariosRemovidos = (grupoAntigo.usuarios || []).filter(
            e => !usuariosNormalizados.includes(e.toLowerCase().trim())
          );
          
          for (const userEmail of usuariosRemovidos) {
            const userRef = doc(db, "users", userEmail);
            const userSnap = await getDoc(userRef);
            
            if (userSnap.exists()) {
              const userData = userSnap.data();
              const gruposAtuais = userData.grupos || [];
              
              // Remover este grupo da lista
              await updateDoc(userRef, {
                grupos: gruposAtuais.filter((gid: string) => gid !== grupoId)
              });
            }
          }
        }
      }

      setGroupForm({ nome: "", clientesIds: [], usuariosEmails: [] });
      setEditingGroupId(null);
      setShowGroupForm(false);
      await loadAll();
    } catch (error) {
      alert("Erro ao salvar grupo");
    } finally {
      setSavingGroup(false);
    }
  }

  function handleEditGroup(grupo: Grupo) {
    setEditingGroupId(grupo.id);
    setGroupForm({
      nome: grupo.nome,
      clientesIds: grupo.clientes || [],
      usuariosEmails: grupo.usuarios || []
    });
    setShowGroupForm(true);
  }

  async function handleDeleteGroup(id: string) {
    if (!confirm("Deseja realmente excluir este grupo?")) return;
    try {
      await deleteDoc(doc(db, "grupos", id));
      await loadAll();
    } catch (error) {
      alert("Erro ao excluir grupo");
    }
  }

  if (!isAdmin) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800">Acesso negado. Apenas administradores podem acessar esta página.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="flex items-center justify-center py-12">
          <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Gestão do Sistema</h1>
        <p className="text-gray-600">Gerencie usuários, clientes e grupos de acesso</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("usuarios")}
          className={`px-6 py-3 font-medium transition-colors border-b-2 ${
            activeTab === "usuarios"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <Users className="w-4 h-4 inline mr-2" />
          Usuários ({usuarios.length})
        </button>
        <button
          onClick={() => setActiveTab("clientes")}
          className={`px-6 py-3 font-medium transition-colors border-b-2 ${
            activeTab === "clientes"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <Building2 className="w-4 h-4 inline mr-2" />
          Clientes ({clientes.length})
        </button>
        <button
          onClick={() => setActiveTab("grupos")}
          className={`px-6 py-3 font-medium transition-colors border-b-2 ${
            activeTab === "grupos"
              ? "border-purple-600 text-purple-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          <Shield className="w-4 h-4 inline mr-2" />
          Grupos ({grupos.length})
        </button>
      </div>

      {/* Conteúdo das Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        {/* TAB USUÁRIOS */}
        {activeTab === "usuarios" && (
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Gerenciar Usuários</h2>
              <button
                onClick={() => {
                  setShowUserForm(true);
                  setEditingUserEmail(null);
                  setUserForm({ email: "", nome: "", senha: "", gruposIds: [] });
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors flex items-center gap-2 font-medium"
              >
                <Plus className="w-4 h-4" />
                Novo Usuário
              </button>
            </div>

            {/* Formulário de Usuário */}
            {showUserForm && (
              <div className="bg-indigo-50 rounded-lg border border-indigo-200 p-6 mb-6">
                <h3 className="text-lg font-semibold text-indigo-900 mb-4">
                  {editingUserEmail ? "Editar Usuário" : "Criar Novo Usuário"}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      <Mail className="w-4 h-4 inline mr-1" />
                      Email *
                    </label>
                    <input
                      type="email"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
                      placeholder="usuario@empresa.com"
                      value={userForm.email}
                      onChange={e => setUserForm(prev => ({ ...prev, email: e.target.value }))}
                      disabled={!!editingUserEmail}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      <Users className="w-4 h-4 inline mr-1" />
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="João Silva"
                      value={userForm.nome}
                      onChange={e => setUserForm(prev => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      <KeyRound className="w-4 h-4 inline mr-1" />
                      {editingUserEmail ? "Nova Senha (deixe vazio para não alterar)" : "Senha Inicial * (mín. 6 caracteres)"}
                    </label>
                    <input
                      type="password"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder={editingUserEmail ? "Deixe vazio para manter a senha atual" : "••••••••"}
                      value={userForm.senha}
                      onChange={e => setUserForm(prev => ({ ...prev, senha: e.target.value }))}
                    />
                  </div>
                </div>

                <p className="text-sm text-gray-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
                  ℹ️ Para vincular usuários a grupos, utilize a aba <strong>Grupos</strong> e adicione os emails dos usuários.
                </p>

                <div className="flex gap-2">
                  <button
                    onClick={handleSaveUser}
                    disabled={savingUser}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingUser ? "Salvando..." : (editingUserEmail ? "Atualizar Usuário" : "Criar Usuário")}
                  </button>
                  <button
                    onClick={() => {
                      setShowUserForm(false);
                      setEditingUserEmail(null);
                      setUserForm({ email: "", nome: "", senha: "", gruposIds: [] });
                    }}
                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded-lg transition-colors flex items-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* Tabela de Usuários */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Email</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Nome</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Papel</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {usuarios.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                        Nenhum usuário cadastrado
                      </td>
                    </tr>
                  ) : (
                    usuarios.map(usuario => (
                      <tr key={usuario.email} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">{usuario.email}</td>
                        <td className="px-4 py-3 text-sm text-gray-900">{usuario.nome}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            usuario.role === "admin" ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-800"
                          }`}>
                            {usuario.role === "admin" ? "Admin" : "Usuário"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEditUser(usuario)}
                            className="text-indigo-600 hover:text-indigo-800 p-2"
                            title="Editar"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(usuario.email)}
                            className="text-red-600 hover:text-red-800 p-2"
                            title="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB CLIENTES */}
        {activeTab === "clientes" && (
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Gerenciar Clientes</h2>
              <button
                onClick={() => {
                  setShowClientForm(true);
                  setEditingClientId(null);
                  setClientForm({ nome: "", cnpj: "", produtosIds: [] });
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2 font-medium"
              >
                <Plus className="w-4 h-4" />
                Novo Cliente
              </button>
            </div>

            {/* Formulário de Cliente */}
            {showClientForm && (
              <div className="bg-blue-50 rounded-lg border border-blue-200 p-6 mb-6">
                <h3 className="text-lg font-semibold text-blue-900 mb-4">
                  {editingClientId ? "Editar Cliente" : "Criar Novo Cliente"}
                </h3>
                <div className="space-y-4 mb-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <Building2 className="w-4 h-4 inline mr-1" />
                        Nome do Cliente *
                      </label>
                      <input
                        type="text"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Empresa XYZ Ltda"
                        value={clientForm.nome}
                        onChange={e => setClientForm(prev => ({ ...prev, nome: e.target.value }))}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">CNPJ (opcional)</label>
                      <input
                        type="text"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="00.000.000/0000-00"
                        value={clientForm.cnpj}
                        onChange={e => setClientForm(prev => ({ ...prev, cnpj: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      <Shield className="w-4 h-4 inline mr-1" />
                      Produtos Disponíveis para este Cliente
                    </label>
                    <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3 bg-white">
                      {produtos.length === 0 ? (
                        <p className="text-sm text-gray-500">Nenhum produto cadastrado</p>
                      ) : (
                        produtos.map(produto => (
                          <label key={produto.id} className="flex items-center gap-2 py-1 hover:bg-gray-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={clientForm.produtosIds.includes(produto.id)}
                              onChange={() => {
                                setClientForm(prev => ({
                                  ...prev,
                                  produtosIds: prev.produtosIds.includes(produto.id)
                                    ? prev.produtosIds.filter(id => id !== produto.id)
                                    : [...prev.produtosIds, produto.id]
                                }));
                              }}
                              className="w-4 h-4 text-blue-600"
                            />
                            <span className="text-sm">{produto.nome}</span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleSaveClient}
                    disabled={savingClient}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingClient ? "Salvando..." : editingClientId ? "Atualizar" : "Criar Cliente"}
                  </button>
                  <button
                    onClick={() => {
                      setShowClientForm(false);
                      setClientForm({ nome: "", cnpj: "", produtosIds: [] });
                      setEditingClientId(null);
                    }}
                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded-lg transition-colors flex items-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* Tabela de Clientes */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Nome</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">CNPJ</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Produtos</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {clientes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                        Nenhum cliente cadastrado
                      </td>
                    </tr>
                  ) : (
                    clientes.map(cliente => (
                      <tr key={cliente.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">{cliente.nome}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{cliente.cnpj || "—"}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {cliente.produtos && cliente.produtos.length > 0 
                            ? `${cliente.produtos.length} produto(s)` 
                            : "Nenhum"}
                        </td>
                        <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEditClient(cliente)}
                            className="text-blue-600 hover:text-blue-800 p-2"
                            title="Editar"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteClient(cliente.id)}
                            className="text-red-600 hover:text-red-800 p-2"
                            title="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB GRUPOS */}
        {activeTab === "grupos" && (
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Gerenciar Grupos</h2>
              <button
                onClick={() => {
                  setShowGroupForm(true);
                  setEditingGroupId(null);
                  setGroupForm({ nome: "", clientesIds: [], usuariosEmails: [] });
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors flex items-center gap-2 font-medium"
              >
                <Plus className="w-4 h-4" />
                Novo Grupo
              </button>
            </div>

            {/* Formulário de Grupo */}
            {showGroupForm && (
              <div className="bg-purple-50 rounded-lg border border-purple-200 p-6 mb-6">
                <h3 className="text-lg font-semibold text-purple-900 mb-4">
                  {editingGroupId ? "Editar Grupo" : "Criar Novo Grupo"}
                </h3>
                <div className="space-y-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      <Shield className="w-4 h-4 inline mr-1" />
                      Nome do Grupo *
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="Grupo A, Clientes Premium, etc"
                      value={groupForm.nome}
                      onChange={e => setGroupForm(prev => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <Building2 className="w-4 h-4 inline mr-1" />
                        Clientes com Acesso
                      </label>
                      <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3 bg-white">
                        {clientes.length === 0 ? (
                          <p className="text-sm text-gray-500">Nenhum cliente cadastrado</p>
                        ) : (
                          clientes.map(cliente => (
                            <label key={cliente.id} className="flex items-center gap-2 py-1 hover:bg-gray-50 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={groupForm.clientesIds.includes(cliente.id)}
                                onChange={() => {
                                  setGroupForm(prev => ({
                                    ...prev,
                                    clientesIds: prev.clientesIds.includes(cliente.id)
                                      ? prev.clientesIds.filter(id => id !== cliente.id)
                                      : [...prev.clientesIds, cliente.id]
                                  }));
                                }}
                                className="w-4 h-4 text-purple-600"
                              />
                              <span className="text-sm">{cliente.nome}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <Users className="w-4 h-4 inline mr-1" />
                        Usuários do Grupo
                      </label>
                      <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3 bg-white">
                        {usuarios.length === 0 ? (
                          <p className="text-sm text-gray-500">Nenhum usuário cadastrado</p>
                        ) : (
                          usuarios.map(usuario => (
                            <label key={usuario.email} className="flex items-center gap-2 py-1 hover:bg-gray-50 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={groupForm.usuariosEmails.includes(usuario.email)}
                                onChange={() => {
                                  setGroupForm(prev => ({
                                    ...prev,
                                    usuariosEmails: prev.usuariosEmails.includes(usuario.email)
                                      ? prev.usuariosEmails.filter(e => e !== usuario.email)
                                      : [...prev.usuariosEmails, usuario.email]
                                  }));
                                }}
                                className="w-4 h-4 text-purple-600"
                              />
                              <span className="text-sm">{usuario.nome || usuario.email}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleSaveGroup}
                    disabled={savingGroup}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingGroup ? "Salvando..." : editingGroupId ? "Atualizar" : "Criar Grupo"}
                  </button>
                  <button
                    onClick={() => {
                      setShowGroupForm(false);
                      setGroupForm({ nome: "", clientesIds: [], usuariosEmails: [] });
                      setEditingGroupId(null);
                    }}
                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded-lg transition-colors flex items-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* Tabela de Grupos */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Nome</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Clientes</th>
                    <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">Usuários</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {grupos.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                        Nenhum grupo cadastrado
                      </td>
                    </tr>
                  ) : (
                    grupos.map(grupo => (
                      <tr key={grupo.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">{grupo.nome}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {grupo.clientes?.length > 0 ? `${grupo.clientes.length} cliente(s)` : "Nenhum"}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {grupo.usuarios?.length > 0 ? `${grupo.usuarios.length} usuário(s)` : "Nenhum"}
                        </td>
                        <td className="px-4 py-3 text-right flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEditGroup(grupo)}
                            className="text-purple-600 hover:text-purple-800 p-2"
                            title="Editar"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteGroup(grupo.id)}
                            className="text-red-600 hover:text-red-800 p-2"
                            title="Excluir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
