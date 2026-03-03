import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Plus, X } from "lucide-react";
import { db } from "../firebase";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import type { Projeto } from "../types/projeto";
import { labelFromSlug, slugFromLabel } from "../utils/normalize";
import { criarProjetoComTemplate } from "../utils/criarProjetoComTemplate";
import { criarProjetoPersonalizado } from "../utils/criarProjetoPersonalizado";
import type { Produto } from "../utils/produtoService";
import { useAuth } from "../contexts/AuthContext";
import { getProductIcon } from "../utils/productIcons";

interface Cliente {
  id: string;
  nome: string;
  cnpj?: string;
  produtos?: string[];
}

interface Grupo {
  id: string;
  nome: string;
  clientes?: string[];
}

interface Props {
  onVoltar: () => void;
  onAbrirProjeto: (id: string) => void;
}

const normalizarTexto = (valor: string) =>
  valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

export default function ProductPanel({ onVoltar, onAbrirProjeto }: Props) {
  const { produtoId } = useParams<{ produtoId: string }>();
  const { user, isAdmin, grupoAtivo, clienteSelecionado } = useAuth();
  const [produto, setProduto] = useState<Produto | null>(null);
  const [projetos, setProjetos] = useState<Projeto[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [clientesPermitidos, setClientesPermitidos] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [modalAberto, setModalAberto] = useState(false);
  const [criandoProjeto, setCriandoProjeto] = useState(false);
  const [formData, setFormData] = useState({ nome: "", cliente: "", clienteId: "", erpSelecionado: "" });

  useEffect(() => {
    carregarDados();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtoId, clienteSelecionado, isAdmin, user?.grupos?.join(","), grupoAtivo]);

  async function carregarDados() {
    try {
      setLoading(true);

      // Carregar produto
      let produtoAtual: Produto | null = null;
      if (produtoId) {
        try {
          const produtoDoc = await getDoc(doc(db, "produtos", produtoId));
          if (produtoDoc.exists()) {
            produtoAtual = produtoDoc.data() as Produto;
            setProduto(produtoAtual);
          } else {
            // Fallback pelo slug
            produtoAtual = { id: produtoId, nome: labelFromSlug(produtoId), cor: "bg-slate-500" };
            setProduto(produtoAtual);
          }
        } catch (e) {
          console.warn("Falha ao carregar produto, usando fallback", e);
          produtoAtual = { id: produtoId, nome: labelFromSlug(produtoId), cor: "bg-slate-500" };
          setProduto(produtoAtual);
        }
      } else {
        setProduto(null);
      }

      // Carregar clientes e grupos
      const [clientesSnap, gruposSnap] = await Promise.all([
        getDocs(collection(db, "clientes")),
        getDocs(collection(db, "grupos"))
      ]);

      const clientesList = clientesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Cliente[];
      const gruposList = gruposSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Grupo[];
      setClientes(clientesList);
      setGrupos(gruposList);

      // Determinar clientes permitidos (mantém lista completa)
      let clientesPermitidosIds = new Set<string>();
      if (isAdmin) {
        clientesList.forEach(c => clientesPermitidosIds.add(c.id));
      } else if (user?.grupos && user.grupos.length > 0) {
        user.grupos.forEach(grupoId => {
          const g = gruposList.find(x => x.id === grupoId);
          (g?.clientes || []).forEach(cid => clientesPermitidosIds.add(cid));
        });
      }

      // Manter lista completa de clientes permitidos
      // O filtro por cliente selecionado será aplicado apenas nos projetos
      const clientesPermitidosLocal = clientesList.filter(c => clientesPermitidosIds.has(c.id));
      setClientesPermitidos(clientesPermitidosLocal);

      // Carregar e filtrar projetos usando o produto já carregado
      if (produtoAtual) {
        await carregarProjetosFiltrados(clientesPermitidosLocal, produtoAtual);
      } else {
        console.warn("Produto não carregado, pulando filtro de projetos");
      }
    } catch (err) {
      console.error("Erro ao carregar dados:", err);
      setError("Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }

  async function carregarProjetosFiltrados(clientesPermitidosLocal: Cliente[], produtoObj: Produto) {
    console.log("📌 INÍCIO carregarProjetosFiltrados", { produtoId, produto: produtoObj?.nome, clienteSelecionado, clientesPermitidos: clientesPermitidosLocal.map(c => c.id) });
    
    if (!produtoId || !produtoObj) {
      console.warn("⚠️ Abortado: sem produtoId ou produto");
      return;
    }

    try {
      const nomeProduto = produtoObj.nome;
      const slugProduto = slugFromLabel(nomeProduto);
      const chavesProduto = [nomeProduto, produtoId, slugProduto].filter(Boolean) as string[];

      const projetosRef = collection(db, "projetos");
      let snap;
      if (chavesProduto.length > 1) {
        const q = query(projetosRef, where("produto", "in", chavesProduto.slice(0, 10)));
        snap = await getDocs(q);
      } else {
        const q = query(projetosRef, where("produto", "==", nomeProduto));
        snap = await getDocs(q);
      }

      let projetosFiltrados = snap.docs
        .map(d => ({ id: d.id, ...(d.data() as any) })) as Projeto[];

      console.log("🔍 TOTAL projetos encontrados:", projetosFiltrados.length);
      console.log("🔍 Cliente selecionado:", clienteSelecionado);

      // Filtro principal: se há cliente selecionado, mostrar APENAS projetos dele
      if (clienteSelecionado) {
        // Buscar o nome do cliente selecionado
        const clienteObj = clientesPermitidosLocal.find(c => c.id === clienteSelecionado);
        const nomeCliente = clienteObj?.nome;
        const nomeClienteNorm = nomeCliente ? normalizarTexto(nomeCliente) : null;

        console.log("✅ Cliente encontrado:", { id: clienteSelecionado, nome: nomeCliente, norm: nomeClienteNorm });

        // Log de cada projeto ANTES do filtro
        projetosFiltrados.forEach(p => {
          const cli = p.cliente || "";
          const matchId = cli === clienteSelecionado;
          const matchNome = nomeCliente && cli === nomeCliente;
          const matchNorm = nomeClienteNorm && normalizarTexto(cli) === nomeClienteNorm;
          console.log(`📊 Projeto: "${p.nome || p.id}" | Cliente Field: "${cli}" | Match ID: ${matchId} | Match Nome: ${matchNome} | Match Norm: ${matchNorm}`);
        });

        projetosFiltrados = projetosFiltrados.filter(p => {
          const cli = p.cliente || "";
          // Match por ID ou nome (exato ou normalizado)
          return cli === clienteSelecionado || 
                 (nomeCliente && cli === nomeCliente) ||
                 (nomeClienteNorm && normalizarTexto(cli) === nomeClienteNorm);
        });

        console.log("✅ Projetos APÓS filtro:", projetosFiltrados.length);
      } else {
        // Sem cliente selecionado: filtrar por clientes permitidos (usuários não-admin)
        if (!isAdmin && clientesPermitidosLocal.length > 0) {
          const idsPermitidos = new Set(clientesPermitidosLocal.map(c => c.id));
          const nomesPermitidos = new Set(clientesPermitidosLocal.map(c => c.nome || ""));
          const nomesPermitidosNorm = new Set(
            clientesPermitidosLocal.map(c => normalizarTexto(c.nome || ""))
          );

          projetosFiltrados = projetosFiltrados.filter(p => {
            const cli = p.cliente || "";
            return idsPermitidos.has(cli) || 
                   nomesPermitidos.has(cli) || 
                   nomesPermitidosNorm.has(normalizarTexto(cli));
          });
        }
      }

      setProjetos(projetosFiltrados.sort((a, b) => a.nome?.localeCompare(b.nome || "") || 0));
    } catch (err) {
      console.error("Erro ao carregar projetos:", err);
      setError("Erro ao carregar projetos");
    }
  }

  async function handleCriarProjeto(e: React.FormEvent) {
    e.preventDefault();
    if (!produtoId || !produto || !formData.clienteId) {
      alert("Selecione um cliente");
      return;
    }

    setCriandoProjeto(true);
    try {
      let novoProjetoId: string;

      // Buscar nome do cliente selecionado
      const clienteSelecionado = clientesPermitidos.find(c => c.id === formData.clienteId);
      const nomeCliente = clienteSelecionado?.nome || formData.clienteId;

      // Verificar se há template para este produto
      const temTemplate = ["avatax", "tax-central", "tax-compliance", "taxdocs-monitor", "tax-docs-monitor"].includes(produtoId);

      if (temTemplate) {
        // Criar projeto com template
        novoProjetoId = await criarProjetoComTemplate({
          nome: nomeCliente,
          cliente: nomeCliente,
          produtoId: produtoId,
          erpSelecionado: formData.erpSelecionado
        });
      } else {
        // Criar projeto personalizado sem template
        novoProjetoId = await criarProjetoPersonalizado({
          nome: nomeCliente,
          cliente: nomeCliente,
          produto: produto.nome
        });
      }

      console.log("✅ Projeto criado:", novoProjetoId);
      
      // Recarregar lista de projetos com filtro vigente
      if (produto) {
        await carregarProjetosFiltrados(clientesPermitidos, produto);
      }
      
      // Fechar modal e limpar form
      setModalAberto(false);
      setFormData({ nome: "", cliente: "", clienteId: "", erpSelecionado: "" });
      
      // Abrir o projeto recém-criado
      onAbrirProjeto(novoProjetoId);
    } catch (err: any) {
      console.error("Erro ao criar projeto:", err);
      alert(err.message || "Erro ao criar projeto");
    } finally {
      setCriandoProjeto(false);
    }
  }

  if (loading) return <div className="text-center">Carregando...</div>;
  if (error) return <div className="text-center text-red-500">{error}</div>;
  if (!produtoId || !produto) return <div className="text-center">Produto não encontrado</div>;

  const nomeProduto = produto.nome;
  const temTemplate = ["avatax", "tax-central", "tax-compliance", "taxdocs-monitor", "tax-docs-monitor"].includes(produtoId);
  const ProdutoIcon = getProductIcon(produto.id || nomeProduto);

  return (
    <div className="max-w-4xl mx-auto px-4">
      {/* Header */}
      <div className="card card-topline p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={onVoltar}
            className="text-sm text-gray-600 hover:text-gray-800 flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
          {!!clienteSelecionado && (
            <button
              onClick={() => {
                const nomeCli = clientesPermitidos.find(c => c.id === (clienteSelecionado || ""))?.nome || "";
                setFormData(prev => ({ ...prev, clienteId: clienteSelecionado || "", cliente: nomeCli }));
                setModalAberto(true);
              }}
              className="btn btn-primary px-4 py-2 rounded-xl flex items-center gap-2 font-semibold"
            >
              <Plus className="w-5 h-5" />
              Novo Projeto
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="card-icon">
              <ProdutoIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-1">{nomeProduto}</h1>
              <div className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                <span>{projetos.length} {projetos.length === 1 ? "projeto ativo" : "projetos ativos"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Projects grid modernizado */}
      <div className="grid gap-4">
        {projetos.map(p => {
          const progressoVal = p.progresso_geral ?? 0;
          const diasRestantes = p.prazo_fim ? Math.max(0, Math.ceil((new Date(p.prazo_fim).getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : null;
          
          return (
            <button
              key={p.id}
              onClick={() => onAbrirProjeto(p.id)}
              className="card-interactive group"
            >
              <div className="p-6 flex items-center justify-between gap-6">
                {/* Conteúdo principal */}
                <div className="flex-1 text-left space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors mb-1">
                        {p.nome}
                      </h3>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span className="font-medium">Cliente:</span>
                        <span>{p.cliente}</span>
                      </div>
                    </div>
                  </div>

                  {/* Barra de progresso moderna */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-700">Progresso</span>
                      <span className="font-semibold text-gray-900">{progressoVal}%</span>
                    </div>
                    <div className="progress-bar">
                      <div 
                        className="progress-fill" 
                        style={{ width: `${progressoVal}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Indicadores laterais */}
                <div className="flex items-center gap-4 shrink-0">
                  {!p.concluido && progressoVal !== 100 && diasRestantes !== null && (
                    <div className="text-center px-4 py-3 rounded-xl bg-white border border-amber-200 min-w-[100px]">
                      <p className="text-2xl font-bold text-amber-700">{diasRestantes}</p>
                      <p className="text-xs font-medium text-amber-600 uppercase tracking-wide">dias restantes</p>
                    </div>
                  )}

                  {progressoVal === 100 && (
                    <div className="badge-success text-sm font-bold px-4 py-2">
                      ✓ Concluído
                    </div>
                  )}

                  <ChevronRight className="w-6 h-6 text-gray-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            </button>
          );
        })}

        {projetos.length === 0 && (
          <div className="card">
            <div className="p-12 text-center">
              <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                <Plus className="w-8 h-8 text-gray-400" />
              </div>
              <p className="text-gray-500 text-lg mb-2">Nenhum projeto encontrado</p>
              <p className="text-gray-400 text-sm">Crie seu primeiro projeto para começar</p>
            </div>
          </div>
        )}
      </div>

      {/* Modal Novo Projeto - Modernizado */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header do modal */}
            <div className="bg-primary px-6 py-5 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
                  <Plus className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Novo Projeto</h2>
                  <p className="text-sm text-white/80">{nomeProduto}</p>
                </div>
              </div>
              <button
                onClick={() => setModalAberto(false)}
                className="text-white/80 hover:text-white hover:bg-white/10 rounded-lg p-2 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Conteúdo do modal */}
            <form onSubmit={handleCriarProjeto} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Cliente
                </label>
                <div className="input-modern bg-gray-50 text-gray-800">
                  {formData.cliente || clientesPermitidos.find(c => c.id === (clienteSelecionado || ""))?.nome || "Cliente selecionado"}
                </div>
                {/* Hidden field to ensure clienteId is passed */}
                <input type="hidden" value={formData.clienteId} />
              </div>

              {/* Campo ERP apenas para Tax Compliance */}
              {produtoId === "tax-compliance" && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    ERP do Cliente
                  </label>
                  <select
                    value={formData.erpSelecionado}
                    onChange={(e) => setFormData({ ...formData, erpSelecionado: e.target.value })}
                    className="input-modern"
                    required
                  >
                    <option value="">Selecione o ERP...</option>
                    <option value="SAP">SAP - S/HANA (extrator Avalara)</option>
                    <option value="NetSuite">NetSuite (Bundle Avalara)</option>
                    <option value="OUTRO">Outro ERP</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-2 flex items-start gap-2">
                    <span className="text-blue-500 shrink-0">ℹ️</span>
                    <span>Fases específicas do ERP serão incluídas no projeto automaticamente</span>
                  </p>
                </div>
              )}

              {/* Info box */}
              <div className="rounded-xl bg-neutral-100 border border-neutral-200 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
                    <span className="text-sm font-bold">i</span>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed">
                    {temTemplate ? (
                      <>
                        O projeto será criado com o <strong>template completo de {nomeProduto}</strong>,
                        incluindo todas as fases, tarefas e subtarefas padrão.
                      </>
                    ) : (
                      <>
                        O projeto será criado <strong>sem template</strong>. Você poderá adicionar fases e tarefas manualmente após a criação.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Botões de ação */}
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="btn-secondary flex-1"
                  disabled={criandoProjeto}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary flex-1"
                  disabled={criandoProjeto || clientesPermitidos.length === 0}
                >
                  {criandoProjeto ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Criando...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Criar Projeto
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
