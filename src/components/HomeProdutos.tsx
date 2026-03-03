import { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Plus, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { normalizarProduto } from "../utils/normalize";
import { 
  carregarProdutos, 
  adicionarProduto, 
  inicializarProdutosPadrao,
  type Produto 
} from "../utils/produtoService";
import { useAuth } from "../contexts/AuthContext";
import { ClientDropdown } from "./ClientDropdown";
import { getProductIcon } from "../utils/productIcons";

interface Cliente {
  id: string;
  nome: string;
  produtos?: string[];
}

interface Grupo {
  id: string;
  nome: string;
  clientes?: string[];
}

interface Props {
  onAbrirProduto: (id: string) => void;
}

interface Projeto { id: string; produto?: string; cliente?: string; }

const CORES_DISPONIVEIS = [
  { valor: "bg-blue-500", nome: "Azul" },
  { valor: "bg-green-500", nome: "Verde" },
  { valor: "bg-purple-500", nome: "Roxo" },
  { valor: "bg-orange-500", nome: "Laranja" },
  { valor: "bg-red-500", nome: "Vermelho" },
  { valor: "bg-yellow-500", nome: "Amarelo" },
  { valor: "bg-pink-500", nome: "Rosa" },
  { valor: "bg-indigo-500", nome: "Índigo" },
  { valor: "bg-teal-500", nome: "Turquesa" },
  { valor: "bg-gray-500", nome: "Cinza" },
];

const normalizarTexto = (valor: string) =>
  valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

export default function HomeProdutos({ onAbrirProduto }: Props) {
  const { user, isAdmin, clienteSelecionado } = useAuth();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [contagens, setContagens] = useState<Record<string, number>>({});
  const [clientesAcessiveis, setClientesAcessiveis] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [modalAberto, setModalAberto] = useState(false);
  const [criandoProduto, setCriandoProduto] = useState(false);
  const [formData, setFormData] = useState({ nome: "", cor: "bg-blue-500", descricao: "" });
  const produtosBloqueados = !clienteSelecionado;

  useEffect(() => {
    carregarDados();
  }, [clienteSelecionado]);

  async function carregarDados() {
    try {
      setLoading(true);
      
      // Garantir que produtos padrão existam
      await inicializarProdutosPadrao();
      
      // Carregar produtos
      let prods = await carregarProdutos();
      
      // Se um cliente foi selecionado, filtrar apenas os produtos desse cliente
      if (clienteSelecionado) {
        try {
          const clienteSnap = await getDocs(collection(db, "clientes"));
          const clienteDoc = clienteSnap.docs.find(doc => doc.id === clienteSelecionado)?.data();
          
          if (clienteDoc && clienteDoc.produtos && Array.isArray(clienteDoc.produtos)) {
            // Filtrar produtos que o cliente tem acesso
            prods = prods.filter(p => clienteDoc.produtos.includes(p.id) || clienteDoc.produtos.includes(p.nome));
            console.log("🎯 HomeProdutos - Produtos do cliente selecionado:", clienteDoc.produtos);
          }
        } catch (e) {
          console.warn("Erro ao buscar produtos do cliente:", e);
        }
      }
      
      setProdutos(prods);
      
      // Admin vê todos os projetos sem restrição, usuário comum vê apenas projetos de clientes do seu grupo
      let projetos: Projeto[] = [];
      
      console.log("🔍 HomeProdutos - Verificação de acesso:", { isAdmin, userEmail: user?.email, userRole: user?.role, userGrupos: user?.grupos, clienteSelecionado });
      
      if (isAdmin) {
        // Admin: carregar TODOS os projetos (ou filtrar pelo cliente selecionado se houver)
        const snap = await getDocs(collection(db, "projetos"));
        let todosProjetos = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Projeto[];
        
        // Se admin selecionou um cliente, filtrar por ele
        if (clienteSelecionado) {
          const clienteSelecionadoDoc = (await getDocs(collection(db, "clientes"))).docs
            .map(d => ({ id: d.id, ...(d.data() as any) } as Cliente))
            .find(c => c.id === clienteSelecionado);
          const nomeNormalizado = clienteSelecionadoDoc?.nome ? normalizarTexto(clienteSelecionadoDoc.nome) : undefined;

          todosProjetos = todosProjetos.filter(p => {
            const cli = p.cliente || "";
            const matchId = cli === clienteSelecionado;
            const matchNome = nomeNormalizado ? normalizarTexto(cli) === nomeNormalizado : false;
            return matchId || matchNome;
          });
        }
        
        projetos = todosProjetos;
        console.log("✅ HomeProdutos (Admin) - Total de projetos:", snap.docs.length, "filtrados:", projetos.length);
      } else if (user?.grupos && user.grupos.length > 0) {
        // Usuário comum: filtrar por clientes permitidos
        const [clientesSnap, gruposSnap] = await Promise.all([
          getDocs(collection(db, "clientes")),
          getDocs(collection(db, "grupos"))
        ]);
        
        const clientes = clientesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Cliente));
        const grupos = gruposSnap.docs.map(d => ({ id: d.id, ...d.data() } as Grupo));
        
        // Pegar clientes permitidos pelos grupos do usuário (usando IDs)
        const clientesPermitidosIds = new Set<string>();
        user.grupos.forEach(grupoId => {
          const grupo = grupos.find(g => g.id === grupoId);
          if (grupo && grupo.clientes) {
            grupo.clientes.forEach(clienteId => {
              clientesPermitidosIds.add(clienteId);
            });
          }
        });
        
        console.log("🏠 HomeProdutos (Usuário) - Grupos do usuário:", user.grupos);
        console.log("🏠 HomeProdutos (Usuário) - Clientes permitidos IDs:", Array.from(clientesPermitidosIds));
        console.log("🏠 HomeProdutos (Usuário) - Cliente selecionado:", clienteSelecionado);
        
        // Armazenar quantidade de clientes acessíveis
        setClientesAcessiveis(clientesPermitidosIds.size);

        const clienteSelecionadoDoc = clientes.find(c => c.id === clienteSelecionado);
        const nomeClienteNormalizado = clienteSelecionadoDoc?.nome ? normalizarTexto(clienteSelecionadoDoc.nome) : undefined;
        const nomesClientesPermitidos = new Set(
          clientes
            .filter(c => clientesPermitidosIds.has(c.id))
            .map(c => normalizarTexto(c.nome || ""))
        );
        
        // Carregar todos os projetos e filtrar pelos clientes permitidos
        const snap = await getDocs(collection(db, "projetos"));
        let todosProjetos = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Projeto[];
        
        // Se um cliente foi selecionado, mostrar apenas projetos dele
        if (clienteSelecionado) {
          // Verificar se o cliente selecionado está nos clientes permitidos
          if (clientesPermitidosIds.has(clienteSelecionado)) {
            todosProjetos = todosProjetos.filter(p => {
              const cli = p.cliente || "";
              const matchId = cli === clienteSelecionado;
              const matchNome = nomeClienteNormalizado ? normalizarTexto(cli) === nomeClienteNormalizado : false;
              return matchId || matchNome;
            });
          } else {
            // Cliente selecionado não permitido para este usuário
            todosProjetos = [];
          }
        } else {
          // Sem cliente selecionado, mostrar projetos de todos os clientes permitidos
          todosProjetos = todosProjetos.filter(p => {
            const cli = p.cliente || "";
            return clientesPermitidosIds.has(cli) || nomesClientesPermitidos.has(normalizarTexto(cli));
          });
        }
        
        projetos = todosProjetos;
        console.log("🏠 HomeProdutos (Usuário) - Projetos filtrados:", projetos.length);
      } else {
        // Usuário sem grupos: nenhum projeto
        console.log("🏠 HomeProdutos - Usuário sem grupos");
        setClientesAcessiveis(0);
        projetos = [];
      }
      
      const porLabel = projetos.reduce((acc, p) => {
        const label = normalizarProduto(p.produto || "");
        acc[label] = (acc[label] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      console.log("📊 HomeProdutos - Contagens por label:", porLabel);
      
      setContagens(porLabel);
    } catch (e) {
      console.error(e);
      setError("Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }

  async function handleCriarProduto(e: React.FormEvent) {
    e.preventDefault();
    if (!formData.nome.trim()) {
      alert("Preencha o nome do produto");
      return;
    }

    setCriandoProduto(true);
    try {
      await adicionarProduto({
        nome: formData.nome.trim(),
        cor: formData.cor,
        descricao: formData.descricao.trim(),
      });

      // Recarregar produtos
      await carregarDados();
      
      // Fechar modal e limpar form
      setModalAberto(false);
      setFormData({ nome: "", cor: "bg-blue-500", descricao: "" });
    } catch (err: any) {
      console.error("Erro ao criar produto:", err);
      alert(err.message || "Erro ao criar produto");
    } finally {
      setCriandoProduto(false);
    }
  }

  if (loading) return (
    <div className="relative min-h-screen bg-gradient-to-br from-gray-100 via-slate-100 to-gray-50">
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-start justify-between gap-6 mb-8">
          <div className="flex-shrink-0 w-56 sticky top-24">
            <div className="h-10 bg-gray-200 rounded-lg animate-pulse" />
          </div>
          <div className="flex-grow">
            <div className="h-10 bg-gray-200 rounded-lg w-32 animate-pulse mb-8" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-48 bg-gray-200 rounded-2xl animate-pulse" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
  if (error) return <div className="text-center text-red-500">{error}</div>;

  // Verificar se usuário tem acesso configurado
  // Regra simplificada: Admin sempre tem acesso. Usuário comum tem acesso
  // se tiver ao menos um grupo vinculado (independente de já existir projeto).
  const temAcesso = isAdmin || (!!user?.grupos && user.grupos.length > 0);
  
  console.log("🔐 HomeProdutos - Acesso:", { 
    temAcesso, 
    isAdmin, 
    userRole: user?.role, 
    userGrupos: user?.grupos,
    clientesAcessiveis,
    totalProjetos: Object.keys(contagens).length
  });

  // Estilos neutros: removemos fundo por produto e utilizamos card neutro com linha superior
  const productCardClass = "relative rounded-2xl border card card-topline p-6 text-center overflow-hidden group";

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-gray-100 via-slate-100 to-gray-50">
      {/* Fundo decorativo */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute inset-0">
          {/* Gradientes de fundo */}
          <div className="absolute top-20 left-1/4 w-[600px] h-[600px] bg-gradient-to-br from-blue-400/30 to-cyan-400/30 rounded-full blur-3xl" />
          <div className="absolute top-20 right-1/4 w-[600px] h-[600px] bg-gradient-to-br from-violet-400/30 to-purple-400/30 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-t from-indigo-400/20 to-transparent rounded-full blur-3xl" />
          
          {/* Título decorativo grande */}
          <div className="absolute top-32 left-1/2 -translate-x-1/2 text-center w-full">
            <h1 className="text-[10rem] font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-violet-500 to-purple-500 opacity-[0.07] select-none whitespace-nowrap">
              Painel de Projetos
            </h1>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-start justify-between gap-6 mb-8">
          {/* Coluna esquerda: Dropdown */}
          <div className="flex-shrink-0 w-56 sticky top-28 z-20">
            <ClientDropdown />
          </div>

          {/* Coluna direita: Título e Botão */}
          <div className="flex-grow">
            <div className="flex items-center justify-between mb-8">
              <h1 className="text-3xl font-bold text-slate-900">Produtos</h1>
              {isAdmin && (
                <button
                  onClick={() => setModalAberto(true)}
                  className="btn-accent px-5 py-2.5 rounded-xl flex items-center gap-2 font-semibold"
                >
                  <Plus className="w-5 h-5" />
                  Novo Produto
                </button>
              )}
            </div>

        {!isAdmin && !temAcesso && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="bg-red-50 border-2 border-red-200 rounded-xl p-6 mb-8"
          >
            <p className="text-lg font-semibold text-red-800 mb-2">
              Você não tem acesso a nenhum projeto do Portal.
            </p>
            <p className="text-sm text-red-700">
              Contate o administrador para obter acesso a um grupo e visualizar os projetos.
            </p>
          </motion.div>
        )}

            <div className="relative">
              <motion.div 
                className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${produtosBloqueados ? 'opacity-60 blur-[1px] pointer-events-none' : ''}`}
                layout
              >
                <AnimatePresence mode="wait">
                  {produtos.map((produto, index) => (
                    <motion.button
                      key={produto.id}
                      onClick={() => onAbrirProduto(produto.id)}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.3, delay: index * 0.05 }}
                      whileHover={{ scale: 1.02, y: -4 }}
                      className={productCardClass}
                    >
                      <div className="relative z-10">
                        <div className="card-icon mb-4 mx-auto">
                          {(() => {
                            const Icon = getProductIcon(produto.id || produto.nome);
                            return <Icon className="w-6 h-6" />;
                          })()}
                        </div>
                        <h2 className="text-xl font-semibold text-slate-900 mb-2 tracking-tight">{produto.nome}</h2>
                        <p className="text-sm text-slate-600 font-medium">
                          {(contagens[produto.nome] || 0) > 0 
                            ? `${contagens[produto.nome]} projeto${(contagens[produto.nome] || 0) === 1 ? '' : 's'}` 
                            : 'Nenhum projeto'
                          }
                        </p>
                      </div>
                    </motion.button>
                  ))}
                </AnimatePresence>
              </motion.div>

              {!clienteSelecionado && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0 z-10 flex items-center justify-center"
                >
                  <div className="px-6 py-4 bg-white/90 border-2 border-yellow-400 rounded-2xl shadow-xl backdrop-blur-sm text-center max-w-md">
                    <p className="text-lg font-bold text-yellow-800 mb-1">Selecione um cliente para acessar os produtos.</p>
                    <p className="text-sm text-yellow-700">Escolha um cliente no painel à esquerda para liberar a navegação.</p>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Novo Produto */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Novo Produto</h2>
              <button
                onClick={() => setModalAberto(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCriarProduto} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nome do Produto
                </label>
                <input
                  type="text"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Ex: Meu Produto"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cor
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {CORES_DISPONIVEIS.map(cor => (
                    <button
                      key={cor.valor}
                      type="button"
                      onClick={() => setFormData({ ...formData, cor: cor.valor })}
                      className={`w-full h-10 rounded-lg ${cor.valor} ${
                        formData.cor === cor.valor 
                          ? 'ring-4 ring-blue-300' 
                          : 'hover:ring-2 ring-gray-300'
                      }`}
                      title={cor.nome}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Descrição (opcional)
                </label>
                <textarea
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Breve descrição do produto"
                  rows={3}
                />
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-blue-800">
                  ℹ️ O produto aparecerá como um card na home. Você poderá criar projetos usando templates ou manualmente.
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  disabled={criandoProduto}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 btn-accent rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={criandoProduto}
                >
                  {criandoProduto ? "Criando..." : "Criar Produto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
