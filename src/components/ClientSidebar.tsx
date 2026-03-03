import { useState, useEffect } from "react";
import { ChevronDown, Menu, X, Search } from "lucide-react";
import { db } from "../firebase";
import { collection, getDocs } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";

interface Cliente {
  id: string;
  nome: string;
}

interface Grupo {
  id: string;
  clientes?: string[];
  nome?: string;
}

interface Props {
  onClienteSelecionado?: (clienteId: string | null, clienteNome: string | null) => void;
}

export default function ClientSidebar({ onClienteSelecionado }: Props) {
  const { user, isAdmin, clienteSelecionado, setClienteSelecionado } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clientesAcessiveis, setClientesAcessiveis] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [sidebarAberto, setSidebarAberto] = useState(true);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    carregarClientes();
  }, [user, isAdmin]);

  async function carregarClientes() {
    try {
      setLoading(true);

      // Carregar todos os clientes
      const clientesSnap = await getDocs(collection(db, "clientes"));
      const todosClientes = clientesSnap.docs.map(d => ({
        id: d.id,
        nome: d.data().nome || d.id,
      } as Cliente));

      setClientes(todosClientes);

      if (isAdmin) {
        // Admin vê todos os clientes
        setClientesAcessiveis(todosClientes);
      } else if (user?.grupos && user.grupos.length > 0) {
        // Usuário comum: filtrar por clientes dos seus grupos
        const gruposSnap = await getDocs(collection(db, "grupos"));
        const grupos = gruposSnap.docs.map(d => ({ id: d.id, ...d.data() } as Grupo));

        const clientesPermitidosSet = new Set<string>();
        user.grupos.forEach(grupoId => {
          const grupo = grupos.find(g => g.id === grupoId);
          if (grupo?.clientes) {
            grupo.clientes.forEach(clienteId => {
              const cliente = todosClientes.find(c => c.id === clienteId);
              if (cliente) {
                clientesPermitidosSet.add(cliente.id);
              }
            });
          }
        });

        const clientesFiltered = todosClientes.filter(c => clientesPermitidosSet.has(c.id));
        setClientesAcessiveis(clientesFiltered);

        // Se não tem cliente selecionado, selecionar o primeiro disponível
        if (!clienteSelecionado && clientesFiltered.length > 0) {
          const primeiroCliente = clientesFiltered[0];
          setClienteSelecionado(primeiroCliente.id);
          onClienteSelecionado?.(primeiroCliente.id, primeiroCliente.nome);
        }
      }
    } catch (error) {
      console.error("Erro ao carregar clientes:", error);
    } finally {
      setLoading(false);
    }
  }

  // Filtrar clientes por busca
  const clientesFiltrados = clientesAcessiveis.filter(c =>
    c.nome.toLowerCase().includes(busca.toLowerCase())
  );

  // Encontrar nome do cliente selecionado
  const nomeClienteSelecionado = clientesAcessiveis.find(c => c.id === clienteSelecionado)?.nome;

  const handleSelecionarCliente = (clienteId: string, clienteNome: string) => {
    setClienteSelecionado(clienteId);
    onClienteSelecionado?.(clienteId, clienteNome);
    // Fechar sidebar em mobile após seleção
    if (window.innerWidth < 768) {
      setSidebarAberto(false);
    }
  };

  return (
    <>
      {/* Botão hamburger (mobile) */}
      <button
        onClick={() => setSidebarAberto(!sidebarAberto)}
        className="md:hidden fixed bottom-6 right-6 z-40 bg-blue-600 text-white p-3 rounded-full shadow-lg hover:bg-blue-700 transition-colors"
        aria-label="Abrir menu de clientes"
      >
        {sidebarAberto ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Overlay (mobile) */}
      {sidebarAberto && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-30 transition-opacity"
          onClick={() => setSidebarAberto(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed md:static
          left-0 top-0
          w-64 h-screen
          bg-white
          border-r border-gray-200
          overflow-y-auto
          z-30
          transition-transform duration-300 transform
          md:translate-x-0
          ${sidebarAberto ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-br from-blue-50 to-indigo-50 border-b border-gray-200 p-4">
          <h2 className="text-lg font-bold text-gray-900 mb-3">Clientes</h2>

          {/* Barra de busca */}
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar cliente..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            />
          </div>
        </div>

        {/* Lista de clientes */}
        <div className="p-3 space-y-2">
          {loading ? (
            <div className="text-center py-8 text-gray-400 text-sm">
              Carregando clientes...
            </div>
          ) : clientesFiltrados.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">
              {busca ? "Nenhum cliente encontrado" : "Nenhum cliente disponível"}
            </div>
          ) : (
            clientesFiltrados.map(cliente => (
              <button
                key={cliente.id}
                onClick={() => handleSelecionarCliente(cliente.id, cliente.nome)}
                className={`
                  w-full px-4 py-3 rounded-lg text-left transition-all duration-200
                  ${
                    clienteSelecionado === cliente.id
                      ? "bg-blue-600 text-white shadow-md"
                      : "bg-gray-50 text-gray-900 hover:bg-gray-100"
                  }
                `}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="font-medium text-sm">{cliente.nome}</p>
                    <p className={`text-xs ${clienteSelecionado === cliente.id ? "text-blue-100" : "text-gray-500"}`}>
                      ID: {cliente.id}
                    </p>
                  </div>
                  {clienteSelecionado === cliente.id && (
                    <ChevronDown className="w-4 h-4 ml-2" />
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer com cliente selecionado */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 p-4">
          <p className="text-xs text-gray-600 mb-2">Cliente selecionado:</p>
          <div className="px-3 py-2 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-sm font-semibold text-blue-900">
              {nomeClienteSelecionado || "Nenhum selecionado"}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
