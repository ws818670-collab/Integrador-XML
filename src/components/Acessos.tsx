import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "../firebase";
import { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";

// Estrutura dinâmica de colunas e registros simples.
// - Configuração em doc: acessos_config/config { columns: [{ id, label }] }
// - Registros em coleção: acessos_clientes, com campos dinâmicos por coluna.id
// - Agora com filtro por grupo: cada registro tem grupoId e cnpj

type Col = { id: string; label: string };

type Row = { id: string; grupoId?: string; cnpj?: string; [key: string]: any };

interface Grupo {
  id: string;
  nome: string;
  cnpjs: string[];
}

export default function Acessos() {
  const navigate = useNavigate();
  const { user, isAdmin, grupoAtivo, setGrupoAtivo } = useAuth();
  const [cols, setCols] = useState<Col[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [selectedColIds, setSelectedColIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [gruposDisponiveis, setGruposDisponiveis] = useState<Grupo[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingColLabel, setAddingColLabel] = useState("");
  const [saving, setSaving] = useState(false);
  // Edição por linha
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editRowDraft, setEditRowDraft] = useState<Record<string, string>>({});
  // Modal para novo registro
  const [modalAberto, setModalAberto] = useState(false);
  const [novoRegistroDraft, setNovoRegistroDraft] = useState<Record<string, string>>({});

  async function loadAll() {
    setLoading(true);
    try {
      // config
      const cfgRef = doc(db, "acessos_config", "config");
      const cfgSnap = await getDoc(cfgRef);
      const columns = (cfgSnap.exists() && Array.isArray((cfgSnap.data() as any).columns))
        ? ((cfgSnap.data() as any).columns as Col[])
        : [];
      setCols(columns);
      setFilters(prev => {
        const next: Record<string, string> = {};
        columns.forEach(c => {
          next[c.id] = prev[c.id] ?? "";
        });
        return next;
      });

      // Carregar grupos do usuário
      if (user) {
        const gruposSnap = await getDocs(collection(db, "grupos"));
        const todosGrupos = gruposSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        
        // Admin vê todos os grupos; usuário normal vê apenas os seus
        const gruposFiltrados = isAdmin 
          ? todosGrupos 
          : todosGrupos.filter(g => user.grupos.includes(g.id));
        
        setGruposDisponiveis(gruposFiltrados);

        // Define primeiro grupo como ativo se ainda não tiver
        if (!grupoAtivo && gruposFiltrados.length > 0) {
          setGrupoAtivo(gruposFiltrados[0].id);
        }
      }

      // rows - filtrar por grupo ativo se existir
      if (grupoAtivo) {
        const q = query(collection(db, "acessos_clientes"), where("grupoId", "==", grupoAtivo));
        const snap = await getDocs(q);
        const list = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        setRows(list);
      } else {
        // Admin sem grupo ativo vê tudo
        const snap = await getDocs(collection(db, "acessos_clientes"));
        const list = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        setRows(list);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { 
    if (user) loadAll(); 
  }, [user, grupoAtivo]);

  useEffect(() => {
    setSelectedColIds(prev => {
      if (cols.length === 0) return [];
      const valid = prev.filter(id => cols.some(c => c.id === id));
      if (valid.length === 0) return cols.map(c => c.id);
      return valid;
    });
  }, [cols]);

  async function addColumn() {
    const label = addingColLabel.trim();
    if (!label) return;
    const id = label.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const next = [...cols, { id, label }];
    setSaving(true);
    try {
      await setDoc(doc(db, "acessos_config", "config"), { columns: next }, { merge: true });
      setCols(next);
      setSelectedColIds(prev => {
        if (prev.includes(id)) return prev;
        if (prev.length === 0) return [id];
        return [...prev, id];
      });
      setAddingColLabel("");
    } finally {
      setSaving(false);
    }
  }

  async function removeColumn(colId: string) {
    const next = cols.filter(c => c.id !== colId);
    setSaving(true);
    try {
      await setDoc(doc(db, "acessos_config", "config"), { columns: next }, { merge: true });
      setCols(next);
    } finally {
      setSaving(false);
    }
  }

  async function addRow() {
    if (!grupoAtivo) {
      alert("Selecione um grupo primeiro");
      return;
    }
    const draft: Record<string, string> = { grupoId: grupoAtivo, cnpj: "" };
    for (const c of cols) draft[c.id] = "";
    setNovoRegistroDraft(draft);
    setModalAberto(true);
  }

  function cancelModal() {
    setModalAberto(false);
    setNovoRegistroDraft({});
  }

  async function salvarNovoRegistro() {
    if (!grupoAtivo) return;
    const data: any = { grupoId: grupoAtivo, cnpj: novoRegistroDraft.cnpj || "" };
    for (const c of cols) data[c.id] = novoRegistroDraft[c.id] || "";
    const ref = await addDoc(collection(db, "acessos_clientes"), data);
    setRows(prev => [...prev, { id: ref.id, ...data }]);
    setModalAberto(false);
    setNovoRegistroDraft({});
  }

  // Edição: buffer local; persistência no Salvar
  function startEdit(row: Row) {
    const draft: Record<string, string> = {};
    for (const c of cols) draft[c.id] = String(row[c.id] ?? "");
    setEditRowDraft(draft);
    setEditingRowId(row.id);
  }

  function cancelEdit() {
    setEditingRowId(null);
    setEditRowDraft({});
  }

  async function saveEdit(rowId: string) {
    const payload: Record<string, any> = {};
    for (const c of cols) payload[c.id] = editRowDraft[c.id] ?? "";
    await updateDoc(doc(db, "acessos_clientes", rowId), payload);
    setRows(prev => prev.map(r => (r.id === rowId ? { ...r, ...payload } : r)));
    setEditingRowId(null);
    setEditRowDraft({});
  }

  function setDraftCell(colId: string, value: string) {
    setEditRowDraft(prev => ({ ...prev, [colId]: value }));
  }

  async function removeRow(rowId: string) {
    await deleteDoc(doc(db, "acessos_clientes", rowId));
    setRows(prev => prev.filter(r => r.id !== rowId));
  }

  const visibleCols = useMemo(() => cols.filter(c => selectedColIds.includes(c.id)), [cols, selectedColIds]);
  const hasCols = cols.length > 0;

  // Filtra os registros conforme os filtros por coluna
  const filteredRows = useMemo(() => {
    const activeFilters = Object.entries(filters).filter(([, value]) => value?.trim().length);
    if (activeFilters.length === 0) return rows;

    return rows.filter(r =>
      activeFilters.every(([colId, value]) =>
        String(r[colId] ?? "").toLowerCase().includes(value.toLowerCase())
      )
    );
  }, [rows, filters]);

  // Ordenar registros alfabeticamente pelo nome do cliente
  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      // Tentar encontrar coluna de cliente (pode ter IDs diferentes)
      const colunaCliente = cols.find(c => 
        c.label.toLowerCase().includes('cliente') || 
        c.label.toLowerCase() === 'nome'
      );
      
      if (colunaCliente) {
        const nomeA = String(a[colunaCliente.id] || '').toLowerCase();
        const nomeB = String(b[colunaCliente.id] || '').toLowerCase();
        return nomeA.localeCompare(nomeB, 'pt-BR');
      }
      
      return 0;
    });
  }, [filteredRows, cols]);

  if (loading) return <div className="max-w-5xl mx-auto p-4">Carregando...</div>;

  const grupoAtual = gruposDisponiveis.find(g => g.id === grupoAtivo);

  return (
    <div className="w-full min-h-screen bg-[rgb(var(--color-bg))]">
      <div className="px-6 py-4 border-b border-[rgb(var(--color-border))]">
        <h1 className="text-2xl font-bold text-[rgb(var(--color-title))]">Acessos de Clientes</h1>
        {grupoAtivo && (
          <p className="text-sm text-[rgb(var(--color-text))] mt-1">
            {sortedRows.length} {sortedRows.length === 1 ? 'cliente' : 'clientes'} encontrados
          </p>
        )}
      </div>

      <div className="flex flex-col p-6 gap-6">
        <div className="flex items-center justify-between">
          <div />

          <div className="flex items-center gap-4">
            {/* Botão Importar JDMS */}
            <button
              onClick={() => navigate('/importar-jdms')}
              className="btn btn-secondary text-sm"
            >
              📥 Importar Acessos
            </button>

            {/* Seletor de Grupo */}
            {gruposDisponiveis.length > 0 && (
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-[rgb(var(--color-title))]">Grupo:</label>
                <select
                  value={grupoAtivo || ""}
                  onChange={e => setGrupoAtivo(e.target.value)}
                  className="input-modern text-sm"
                >
                  {gruposDisponiveis.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.nome} ({g.cnpjs.length} CNPJs)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {!grupoAtivo && gruposDisponiveis.length === 0 && (
          <div className="card bg-red-50 border-l-4 border-danger p-4">
            <p className="text-base font-medium text-red-800">
              {isAdmin 
                ? "Nenhum grupo cadastrado. Crie grupos em Gestão para começar." 
                : "Você não tem acesso a nenhum projeto do Portal."}
            </p>
            <p className="text-sm text-red-700 mt-2">
              {!isAdmin && "Contate o administrador para obter acesso a um grupo."}
            </p>
          </div>
        )}

        {!grupoAtivo && gruposDisponiveis.length > 0 && (
          <div className="card bg-yellow-50 border-l-4 border-warning p-4">
            <p className="text-sm text-yellow-800">
              Selecione um grupo acima para visualizar os acessos.
            </p>
          </div>
        )}

        {/* Configuração de colunas */}
        <div className="card card-topline p-4">
        <details className="group">
          <summary className="cursor-pointer font-medium text-[rgb(var(--color-title))] hover:text-[rgb(var(--color-primary))] flex items-center gap-2 transition-colors">
            <span className="transition-transform group-open:rotate-90">▶</span>
            Gerenciar Colunas
          </summary>

          <div className="mt-4 space-y-4">
            {/* Adicionar nova coluna */}
            <div>
              <h3 className="text-sm font-medium text-[rgb(var(--color-title))] mb-2">Adicionar coluna</h3>
              <div className="flex gap-2">
                <input
                  className="input-modern flex-1 text-sm"
                  placeholder="Nome da coluna (ex: ERP, Usuário, Senha)"
                  value={addingColLabel}
                  onChange={e => setAddingColLabel(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && addColumn()}
                />
                <button onClick={addColumn} disabled={saving || !addingColLabel.trim()} className="btn btn-primary text-sm">
                  Adicionar
                </button>
              </div>
            </div>

            {/* Lista de colunas para remover */}
            {cols.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-[rgb(var(--color-title))] mb-2">Colunas existentes</h3>
                <ul className="space-y-2 max-h-48 overflow-y-auto border border-[rgb(var(--color-border))] rounded bg-white p-2">
                  {cols.map(c => (
                    <li key={c.id} className="flex items-center justify-between px-2 py-1.5 bg-[rgb(var(--color-bg))] rounded text-sm">
                       <div className="flex items-center gap-2 flex-1">
                         <input
                           type="checkbox"
                           checked={selectedColIds.includes(c.id)}
                           onChange={e => {
                             if (e.target.checked) {
                               setSelectedColIds([...selectedColIds, c.id]);
                             } else {
                               setSelectedColIds(selectedColIds.filter(id => id !== c.id));
                             }
                           }}
                           className="w-4 h-4 cursor-pointer"
                         />
                         <span className="text-[rgb(var(--color-title))]">{c.label}</span>
                       </div>
                      <button
                        onClick={() => removeColumn(c.id)}
                        className="text-danger hover:text-red-800 text-xs font-medium hover:underline"
                      >
                        remover
                      </button>
                    </li>
                  ))}
                </ul>
                 <p className="text-xs text-[rgb(var(--color-text))] mt-2">Marque as colunas que deseja exibir na tabela</p>
              </div>
            )}


        {cols.length === 0 && (
          <p className="text-sm text-[rgb(var(--color-text))] italic">Nenhuma coluna definida. Adicione uma acima.</p>
        )}
          </div>
        </details>
      </div>

      {/* Tabela de registros */}
      <div className="card overflow-hidden flex flex-col flex-grow">
        <div className="flex items-center justify-between p-4 bg-primary/5 border-b border-[rgb(var(--color-border))]">
          <h2 className="font-medium text-[rgb(var(--color-title))]">Registros</h2>
          <button onClick={addRow} disabled={!hasCols} className="btn btn-primary text-sm">
            Novo Registro
          </button>
        </div>

        {!hasCols ? (
          <p className="text-sm text-[rgb(var(--color-text))] p-8 text-center">Defina pelo menos uma coluna para começar.</p>
        ) : visibleCols.length === 0 ? (
          <div className="p-8 text-center flex items-center justify-center flex-grow">
            <div>
              <p className="text-sm text-primary font-medium mb-2">👇 Selecione as colunas acima</p>
              <p className="text-xs text-[rgb(var(--color-text))]">Abra "Gerenciar Colunas" e escolha quais colunas deseja visualizar na tabela</p>
            </div>
          </div>
        ) : (
          <div className="overflow-auto flex-grow">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 bg-neutral-bg z-10">
                <tr>
                  {visibleCols.map(c => (
                    <th key={c.id} className="px-4 py-3 border border-[rgb(var(--color-border))] font-semibold text-left text-[rgb(var(--color-title))] bg-primary/5">
                      {c.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 border border-[rgb(var(--color-border))] font-semibold text-center text-[rgb(var(--color-title))] bg-primary/5 w-32">
                    Ações
                  </th>
                </tr>
                <tr className="bg-neutral-bg">
                  {visibleCols.map(c => (
                    <th key={c.id} className="px-4 py-2 border border-[rgb(var(--color-border))] text-left text-[rgb(var(--color-title))]">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={filters[c.id] ?? ""}
                          onChange={e => setFilters(prev => ({ ...prev, [c.id]: e.target.value }))}
                          placeholder="Filtrar"
                          className="input-modern w-full text-sm"
                        />
                        {filters[c.id]?.length ? (
                          <button
                            onClick={() => setFilters(prev => ({ ...prev, [c.id]: "" }))}
                            className="text-xs text-[rgb(var(--color-text))] hover:text-[rgb(var(--color-title))]"
                            title="Limpar filtro"
                          >
                            ✕
                          </button>
                        ) : null}
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-2 border border-[rgb(var(--color-border))] text-center text-[rgb(var(--color-title))]">
                    {Object.values(filters).some(v => v?.trim()) && (
                      <button
                        onClick={() => setFilters(visibleCols.reduce((acc, col) => ({ ...acc, [col.id]: "" }), {} as Record<string, string>))}
                        className="text-xs text-primary hover:text-primary font-medium"
                      >
                        Limpar todos
                      </button>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleCols.length + 1} className="px-4 py-16 text-center text-[rgb(var(--color-text))] border border-[rgb(var(--color-border))]">
                      <div>
                        <p className="text-sm font-medium mb-1">Tabela vazia</p>
                        <p className="text-xs">Clique em "Novo Registro" para começar a inserir dados</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  sortedRows.map((r, index) => (
                    <tr key={r.id} className="hover:bg-primary/5 transition-colors">
                      {visibleCols.map((c, colIndex) => {
                        const isEditing = editingRowId === r.id;
                        const value = isEditing ? (editRowDraft[c.id] ?? "") : (r[c.id] ?? "");
                        return (
                          <td key={c.id} className="px-4 py-3 border border-[rgb(var(--color-border))] bg-white align-top relative">
                            {/* Número da linha na primeira coluna */}
                            {colIndex === 0 && (
                              <span className="absolute left-1 top-1 text-xs text-[rgb(var(--color-text))] font-mono">
                                {index + 1}
                              </span>
                            )}
                            {isEditing ? (
                              <input
                                type="text"
                                className="w-full px-2 py-1 border border-primary rounded focus:outline-none focus:ring-2 focus:ring-primary focus:bg-primary/5"
                                value={value}
                                onChange={e => setDraftCell(c.id, e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === "Enter") saveEdit(r.id);
                                  if (e.key === "Escape") cancelEdit();
                                }}
                              />
                            ) : (
                              <div className="whitespace-pre-wrap break-words text-[rgb(var(--color-text))]">
                                {String(value || "")}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-4 py-3 border border-[rgb(var(--color-border))] text-center bg-white">
                        {editingRowId === r.id ? (
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => saveEdit(r.id)}
                              className="text-success hover:text-green-700 hover:underline text-xs font-medium"
                            >
                              Salvar
                            </button>
                            <button
                              onClick={cancelEdit}
                              className="text-[rgb(var(--color-text))] hover:text-[rgb(var(--color-title))] hover:underline text-xs font-medium"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => startEdit(r)}
                              className="text-primary hover:text-primary hover:underline text-xs font-medium"
                            >
                              Editar
                            </button>
                            <button 
                              onClick={() => removeRow(r.id)} 
                              className="text-danger hover:text-red-700 hover:underline text-xs font-medium"
                            >
                              Excluir
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>

      {/* Modal para Novo Registro */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="card rounded-lg shadow-lg w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="sticky top-0 bg-primary text-white px-8 py-5 border-b border-primary rounded-t-lg">
              <h2 className="text-xl font-semibold">Novo Registro</h2>
            </div>
            <div className="p-8 space-y-6 overflow-y-auto flex-grow">
              <div>
                <label className="block text-sm font-semibold text-[rgb(var(--color-title))] mb-3">CNPJ</label>
                <input
                  type="text"
                  placeholder="Digite o CNPJ"
                  value={novoRegistroDraft.cnpj || ""}
                  onChange={e => setNovoRegistroDraft(prev => ({ ...prev, cnpj: e.target.value }))}
                  className="input-modern w-full"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {visibleCols.map(col => (
                  <div key={col.id}>
                    <label className="block text-sm font-semibold text-[rgb(var(--color-title))] mb-3">{col.label}</label>
                    <input
                      type="text"
                      placeholder={`Digite ${col.label.toLowerCase()}`}
                      value={novoRegistroDraft[col.id] || ""}
                      onChange={e => setNovoRegistroDraft(prev => ({ ...prev, [col.id]: e.target.value }))}
                      className="input-modern w-full"
                    />
                  </div>
                ))}
              </div>
              {visibleCols.length === 0 && (
                <p className="text-sm text-[rgb(var(--color-text))] italic text-center py-8 bg-[rgb(var(--color-bg))] rounded-lg">
                  📋 Selecione as colunas em "Gerenciar Colunas" para exibir campos
                </p>
              )}
            </div>
            <div className="sticky bottom-0 bg-[rgb(var(--color-bg))] px-8 py-4 border-t border-[rgb(var(--color-border))] flex justify-end gap-4 rounded-b-lg">
              <button onClick={cancelModal} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={salvarNovoRegistro} className="btn btn-primary">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
