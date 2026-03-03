import { useState, useEffect } from "react";
import { db } from "../firebase";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { Search, Calendar, Download, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { Chart as ChartJS, ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Doughnut, Bar } from "react-chartjs-2";
import { exportarExcelAnaliseGeral } from "../utils/exportarExcel";
import { normalizarProduto } from "../utils/normalize";

interface Props {
  user?: any; // usuário logado
  isAdmin?: boolean; // flag de admin
  onAbrirProjeto: (id: string) => void;
  onAbrirProduto: (id: string) => void;
}

interface Projeto {
  id: string;
  nome?: string;
  cliente?: string;
  produto?: string;
  consultor?: string;
  progresso_geral?: number;
  concluido?: boolean;
  data_setup?: string;
  data_teste_unitario?: string;
  data_teste_integrado?: string;
  data_golive?: string;
  golive_concluido?: boolean;
}

interface ProjetoPorProduto { [key: string]: Projeto[] }

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function DashboardGeral({ user, isAdmin, onAbrirProjeto, onAbrirProduto }: Props) {
  const [projetos, setProjetos] = useState<Projeto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [filtros, setFiltros] = useState({ 
    busca: "", 
    status: "Todos os Status", 
    cliente: "Todos os Clientes", 
    produto: "Todos os Produtos",
    consultor: "Todos os Consultores"
  });
  const [ordenacao, setOrdenacao] = useState<{
    campo: 'cliente' | 'setup' | 'teste_unitario' | 'teste_integrado' | 'golive' | 'dias' | 'status' | 'percentual' | 'produto' | 'consultor';
    direcao: 'asc' | 'desc';
  }>({ campo: 'dias', direcao: 'asc' });

  useEffect(() => {
    carregarProjetos();
  }, []);

  async function carregarProjetos() {
    try {
      const snap = await getDocs(collection(db, "projetos"));
      let projetosCarregados = snap.docs
        .map(d => ({ id: d.id, ...(d.data() as any) }) as Projeto)
        .sort((a, b) => a.nome?.localeCompare(b.nome || "") || 0);
      
      // Se usuário não é admin, filtrar por clientes dos seus grupos
      if (!isAdmin && user?.grupos && Array.isArray(user.grupos)) {
        try {
          const [clientesSnap, gruposSnap] = await Promise.all([
            getDocs(collection(db, "clientes")),
            getDocs(collection(db, "grupos"))
          ]);
          
          const clientes = clientesSnap.docs.map(d => ({ id: d.id, ...d.data() } as { id: string; nome: string }));
          const grupos = gruposSnap.docs.map(d => ({ id: d.id, ...d.data() } as { id: string; nome: string; clientes?: string[] }));
          
          // Pegar nomes dos clientes permitidos pelos grupos do usuário
          const clientesPermitidos = new Set<string>();
          user.grupos.forEach((grupoId: string) => {
            const grupo = grupos.find(g => g.id === grupoId);
            if (grupo && grupo.clientes) {
              grupo.clientes.forEach(clienteId => {
                const cliente = clientes.find(c => c.id === clienteId);
                if (cliente) {
                  clientesPermitidos.add(cliente.nome);
                }
              });
            }
          });
          
          // Filtrar projetos pelos nomes dos clientes permitidos
          projetosCarregados = projetosCarregados.filter(p => 
            clientesPermitidos.has(p.cliente || "")
          );
          
          console.log("✅ Dashboard filtrado por grupos do usuário:", { 
            grupos: user.grupos, 
            nomesClientes: Array.from(clientesPermitidos), 
            projetosEncontrados: projetosCarregados.length 
          });
        } catch (e) {
          console.error("Erro ao filtrar por grupos:", e);
        }
      }
      
      setProjetos(projetosCarregados);
    } catch (e) {
      console.error(e);
      setError("Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }

  async function atualizarData(projetoId: string, campo: string, valor: string) {
    try {
      const projetoRef = doc(db, "projetos", projetoId);
      await updateDoc(projetoRef, { [campo]: valor || null });
      
      // Atualizar localmente
      setProjetos(prev => 
        prev.map(p => p.id === projetoId ? { ...p, [campo]: valor || null } : p)
      );
    } catch (e) {
      console.error("Erro ao atualizar data:", e);
      alert("Erro ao salvar data");
    }
  }

  async function toggleGolive(projetoId: string, atual: boolean) {
    try {
      const projetoRef = doc(db, "projetos", projetoId);
      await updateDoc(projetoRef, { golive_concluido: !atual });
      
      setProjetos(prev => 
        prev.map(p => p.id === projetoId ? { ...p, golive_concluido: !atual } : p)
      );
    } catch (e) {
      console.error("Erro ao atualizar flag:", e);
      alert("Erro ao salvar");
    }
  }

  function calcularStatus(p: Projeto): string {
    if (p.golive_concluido) return "Concluído";
    if (p.data_setup || p.data_teste_unitario || p.data_teste_integrado || p.data_golive) {
      return "Em andamento";
    }
    return "Não iniciado";
  }

  function calcularDiasRestantes(dataGolive?: string): number | null {
    if (!dataGolive) return null;
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const golive = new Date(dataGolive + "T00:00:00");
    const diff = Math.ceil((golive.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  }

  function obterCorFarol(dias: number | null): string {
    if (dias === null) return "bg-gray-300";
    if (dias <= 5) return "bg-red-500";
    if (dias <= 20) return "bg-yellow-500";
    return "bg-green-500";
  }

  function ordenarProjetos(campo: typeof ordenacao.campo) {
    const novaDirecao = ordenacao.campo === campo && ordenacao.direcao === 'asc' ? 'desc' : 'asc';
    setOrdenacao({ campo, direcao: novaDirecao });
  }

  // Aplicar filtros (sem ordenação para gráficos)
  const projetosFiltradosSemOrdenacao = projetos.filter(p => {
    const status = calcularStatus(p);
    const matchBusca = !filtros.busca || 
      p.nome?.toLowerCase().includes(filtros.busca.toLowerCase()) ||
      p.cliente?.toLowerCase().includes(filtros.busca.toLowerCase());
    const matchStatus = filtros.status === "Todos os Status" || status === filtros.status;
    const matchCliente = filtros.cliente === "Todos os Clientes" || 
      p.cliente === filtros.cliente;
    const matchProduto = filtros.produto === "Todos os Produtos" || 
      p.produto === filtros.produto;
    const matchConsultor = filtros.consultor === "Todos os Consultores" ||
      p.consultor === filtros.consultor;
    
    return matchBusca && matchStatus && matchCliente && matchProduto && matchConsultor;
  });

  // Aplicar ordenação apenas para a tabela
  const projetosFiltrados = [...projetosFiltradosSemOrdenacao].sort((a, b) => {
    const mult = ordenacao.direcao === 'asc' ? 1 : -1;
    
    switch (ordenacao.campo) {
      case 'cliente':
        return mult * (a.cliente || '').localeCompare(b.cliente || '');
      case 'produto':
        return mult * (a.produto || '').localeCompare(b.produto || '');
      case 'consultor':
        return mult * (a.consultor || '').localeCompare(b.consultor || '');
      case 'setup':
        if (!a.data_setup && !b.data_setup) return 0;
        if (!a.data_setup) return 1;
        if (!b.data_setup) return -1;
        return mult * a.data_setup.localeCompare(b.data_setup);
      case 'teste_unitario':
        if (!a.data_teste_unitario && !b.data_teste_unitario) return 0;
        if (!a.data_teste_unitario) return 1;
        if (!b.data_teste_unitario) return -1;
        return mult * a.data_teste_unitario.localeCompare(b.data_teste_unitario);
      case 'teste_integrado':
        if (!a.data_teste_integrado && !b.data_teste_integrado) return 0;
        if (!a.data_teste_integrado) return 1;
        if (!b.data_teste_integrado) return -1;
        return mult * a.data_teste_integrado.localeCompare(b.data_teste_integrado);
      case 'golive':
        if (!a.data_golive && !b.data_golive) return 0;
        if (!a.data_golive) return 1;
        if (!b.data_golive) return -1;
        return mult * a.data_golive.localeCompare(b.data_golive);
      case 'dias':
        const diasA = calcularDiasRestantes(a.data_golive);
        const diasB = calcularDiasRestantes(b.data_golive);
        if (diasA === null && diasB === null) return 0;
        if (diasA === null) return 1;
        if (diasB === null) return -1;
        return mult * (diasA - diasB);
      case 'status':
        return mult * calcularStatus(a).localeCompare(calcularStatus(b));
      case 'percentual':
        return mult * ((a.progresso_geral || 0) - (b.progresso_geral || 0));
      default:
        return 0;
    }
  });

  // Listas únicas para filtros
  const clientesUnicos = Array.from(new Set(projetos.map(p => p.cliente).filter(Boolean))).sort();
  const produtosUnicos = Array.from(new Set(projetos.map(p => p.produto).filter(Boolean))).sort();
  const consultoresUnicos = Array.from(new Set(projetos.map(p => p.consultor).filter(Boolean))).sort();

  // Dados para gráficos (usando projetos filtrados SEM ordenação da tabela)
  const statusData = {
    emAndamento: projetosFiltradosSemOrdenacao.filter(p => calcularStatus(p) === 'Em andamento').length,
    naoIniciado: projetosFiltradosSemOrdenacao.filter(p => calcularStatus(p) === 'Não iniciado').length,
    concluido: projetosFiltradosSemOrdenacao.filter(p => calcularStatus(p) === 'Concluído').length
  };

  // Gráfico: Status dos projetos (Pizza)
  const statusChartData = {
    labels: ["Em andamento", "Não iniciado", "Concluído"],
    datasets: [{
      data: [statusData.emAndamento, statusData.naoIniciado, statusData.concluido],
      backgroundColor: [
        "#3B82F6", // azul para andamento
        "#E5E7EB", // cinza para não iniciado
        "#10B981"  // verde para concluído
      ],
      borderWidth: 2,
      borderColor: "#ffffff",
      hoverOffset: 6,
    }]
  };

  // Gráfico: Projetos por produto (Pizza)
  const porProduto = projetosFiltradosSemOrdenacao.reduce((acc: Record<string, number>, p) => {
    const nome = (p.produto || "Sem produto").trim() || "Sem produto";
    acc[nome] = (acc[nome] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const produtoChartData = {
    labels: Object.keys(porProduto),
    datasets: [{
      data: Object.values(porProduto),
      backgroundColor: [
        "#8B5CF6", // roxo
        "#EC4899", // rosa
        "#F59E0B", // laranja
        "#10B981", // verde
        "#3B82F6", // azul
        "#6366F1", // indigo
      ],
      borderWidth: 2,
      borderColor: "#ffffff",
      hoverOffset: 6,
    }]
  };

  // Agrupar quantidade de projetos por consultor (Barras verticais)
  const porConsultor = projetosFiltradosSemOrdenacao.reduce((acc: Record<string, number>, p) => {
    const nome = (p.consultor || "Sem consultor").trim() || "Sem consultor";
    acc[nome] = (acc[nome] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Função para gerar cor consistente por consultor (hash baseado)
  function gerarCorConsultor(consultor: string): string {
    const cores = [
      "#FF6B6B", // Vermelho
      "#4ECDC4", // Turquesa
      "#45B7D1", // Azul céu
      "#FFA07A", // Salmão
      "#98D8C8", // Menta
      "#F7DC6F", // Amarelo ouro
      "#BB8FCE", // Roxo
      "#85C1E2", // Azul claro
      "#F8B739", // Laranja
      "#6C5CE7", // Roxo profundo
      "#A29BFE", // Roxo pastel
      "#74B9FF", // Azul pastel
      "#81ECEC", // Ciano
      "#55EFC4", // Verde água
      "#FD79A8", // Rosa
      "#FDCB6E", // Amarelo
      "#6C7A89", // Cinza azulado
      "#E17055", // Laranja avermelhado
      "#0984E3", // Azul profundo
      "#00B894"  // Verde
    ];
    
    if (!consultor || consultor === "Sem consultor") {
      return "#D1D5DB"; // Cinza para sem consultor
    }
    
    // Hash simples baseado na string
    let hash = 0;
    for (let i = 0; i < consultor.length; i++) {
      hash = ((hash << 5) - hash) + consultor.charCodeAt(i);
      hash = hash & hash;
    }
    return cores[Math.abs(hash) % cores.length];
  }

  // Mapa de cores para consultores
  const coresConsultores: Record<string, string> = {};
  Object.keys(porConsultor).forEach(consultor => {
    coresConsultores[consultor] = gerarCorConsultor(consultor);
  });

  const consultorBarData = {
    labels: Object.keys(porConsultor),
    datasets: [{
      label: "Projetos",
      data: Object.values(porConsultor),
      backgroundColor: Object.keys(porConsultor).map(consultor => coresConsultores[consultor]),
      borderRadius: 6,
      borderSkipped: false,
    }]
  };

  // Top 5 projetos com datas mais próximas de entrega (ordenação independente)
  const top5Proximos = projetosFiltradosSemOrdenacao
    .filter(p => p.data_golive && !p.golive_concluido)
    .sort((a, b) => {
      const diasA = calcularDiasRestantes(a.data_golive) ?? 9999;
      const diasB = calcularDiasRestantes(b.data_golive) ?? 9999;
      return diasA - diasB;
    })
    .slice(0, 5);

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: { 
      y: { 
        beginAtZero: true,
        grid: { color: '#f1f5f9' },
        ticks: { color: '#64748b', stepSize: 1 }
      },
      x: {
        grid: { display: false },
        ticks: { color: '#64748b' }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f172a',
        titleColor: '#fff',
        bodyColor: '#e2e8f0',
        padding: 10,
        borderColor: '#334155',
        borderWidth: 1,
      }
    }
  } as const;

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
        position: 'bottom' as const,
        labels: { 
          padding: 15,
          font: { size: 12 },
          color: '#64748b'
        }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        titleColor: '#fff',
        bodyColor: '#e2e8f0',
        padding: 10,
        borderColor: '#334155',
        borderWidth: 1,
      }
    }
  };

  if (loading) return <div className="text-center py-8">Carregando...</div>;
  if (error) return <div className="text-center text-red-500 py-8">{error}</div>;

  return (
    <div className="max-w-full mx-auto px-4 pb-8 bg-[rgb(var(--color-bg))] text-slate-800">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-[rgb(var(--color-title))]">Dashboard Geral</h1>
        <button
          onClick={() => {
            const linhas = projetosFiltrados.map(p => {
              const status = calcularStatus(p);
              const dias = calcularDiasRestantes(p.data_golive);
              const prog = Math.round(Number(p.progresso_geral || 0));
              return {
                Cliente: p.cliente || "",
                Projeto: p.nome || "",
                Produto: p.produto || "",
                Consultor: p.consultor || "",
                Status: status,
                "Data Setup": p.data_setup || "",
                "Data Teste Unit.": p.data_teste_unitario || "",
                "Data Teste Integ.": p.data_teste_integrado || "",
                "Data Go Live": p.data_golive || "",
                "Dias Restantes": dias === null ? "" : dias,
                Percentual: prog,
                "Golive Concluído": p.golive_concluido ? "Sim" : "Não",
              } as const;
            });
            exportarExcelAnaliseGeral(linhas);
          }}
          className="btn btn-secondary text-sm"
          title="Exportar Excel (Análise Geral)"
        >
          <Download className="w-4 h-4" />
          Exportar Excel
        </button>
      </div>

      {/* Filtros e Busca */}
      <div className="card card-topline p-5 mb-6">
        <h2 className="text-sm font-semibold text-[rgb(var(--color-title))] mb-3">Filtros e Busca</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input 
              className="input-modern pl-9" 
              placeholder="Buscar por nome ou cliente" 
              value={filtros.busca} 
              onChange={e => setFiltros({ ...filtros, busca: e.target.value })} 
            />
          </div>
          <select 
            className="input-modern" 
            value={filtros.status} 
            onChange={e => setFiltros({ ...filtros, status: e.target.value })}
          >
            <option>Todos os Status</option>
            <option>Em andamento</option>
            <option>Não iniciado</option>
            <option>Concluído</option>
          </select>
          <select 
            className="input-modern" 
            value={filtros.cliente} 
            onChange={e => setFiltros({ ...filtros, cliente: e.target.value })}
          >
            <option>Todos os Clientes</option>
            {clientesUnicos.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select 
            className="input-modern" 
            value={filtros.produto}
            onChange={e => setFiltros({ ...filtros, produto: e.target.value })}
          >
            <option>Todos os Produtos</option>
            {produtosUnicos.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select 
            className="input-modern" 
            value={filtros.consultor}
            onChange={e => setFiltros({ ...filtros, consultor: e.target.value })}
          >
            <option>Todos os Consultores</option>
            {consultoresUnicos.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Cards Gerenciais */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="card card-topline p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[rgb(var(--color-title))]">Projetos em Andamento</h3>
            <span className="badge badge-primary text-xs">Andamento</span>
          </div>
          <div className="text-3xl font-bold text-[rgb(var(--color-title))] mb-1">{statusData.emAndamento}</div>
          <div className="text-xs text-[rgb(var(--color-text))]">
            {statusData.emAndamento > 0 
              ? `${Math.round((statusData.emAndamento / projetosFiltradosSemOrdenacao.length) * 100)}% do total`
              : 'Nenhum projeto ativo'}
          </div>
        </div>

        <div className="card card-topline p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[rgb(var(--color-title))]">Projetos Concluídos</h3>
            <span className="badge badge-success text-xs">Concluído</span>
          </div>
          <div className="text-3xl font-bold text-[rgb(var(--color-title))] mb-1">{statusData.concluido}</div>
          <div className="text-xs text-[rgb(var(--color-text))]">
            {statusData.concluido > 0
              ? `${Math.round((statusData.concluido / projetos.length) * 100)}% de conclusão geral`
              : 'Nenhum projeto finalizado'}
          </div>
        </div>

        <div className="card card-topline p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[rgb(var(--color-title))]">Não Iniciados</h3>
            <span className="badge badge-warning text-xs">Backlog</span>
          </div>
          <div className="text-3xl font-bold text-[rgb(var(--color-title))] mb-1">{statusData.naoIniciado}</div>
          <div className="text-xs text-[rgb(var(--color-text))]">
            {statusData.naoIniciado > 0
              ? 'Aguardando início'
              : 'Todos os projetos iniciados'}
          </div>
        </div>
      </div>

      {/* Gráficos em Grid 2x2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Status dos Projetos */}
        <div className="card p-6 relative overflow-hidden">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" /> 
            Status dos Projetos
          </h2>
          <div className="h-72 relative">
            <Doughnut data={statusChartData} options={doughnutOptions} />
          </div>
        </div>

        {/* Projetos por Produto */}
        <div className="card p-6 relative overflow-hidden">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" /> 
            Projetos por Produto
          </h2>
          <div className="h-72 relative">
            <Doughnut data={produtoChartData} options={doughnutOptions} />
          </div>
        </div>

        {/* Projetos por Consultor */}
        <div className="card p-6 relative overflow-hidden">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" /> 
            Projetos por Consultor
          </h2>
          <div className="h-72 relative">
            <Bar data={consultorBarData} options={barOptions} />
          </div>
        </div>

        {/* Top 5 Próximas Entregas */}
        <div className="card p-6 relative overflow-hidden">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-danger animate-pulse" /> 
            Top 5 Próximas Entregas
          </h2>
          <div className="space-y-3 relative">
            {top5Proximos.length > 0 ? (
              top5Proximos.map((p, idx) => {
                const dias = calcularDiasRestantes(p.data_golive);
                const corFarol = obterCorFarol(dias);
                return (
                  <div 
                    key={p.id} 
                    className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100 hover:bg-gray-100 transition-colors cursor-pointer"
                    onClick={() => onAbrirProjeto(p.id)}
                  >
                    <div className="flex-shrink-0 w-8 h-8 bg-gradient-to-br from-slate-600 to-slate-700 text-white rounded-lg flex items-center justify-center font-bold text-sm">
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-gray-900 truncate">{p.cliente || "Sem cliente"}</div>
                      <div className="text-xs text-gray-600 truncate">{p.nome || "Sem nome"}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${corFarol}`} />
                      <div className="text-right">
                        <div className="text-sm font-bold text-gray-900">{dias !== null ? dias : "-"}</div>
                        <div className="text-xs text-gray-500">dias</div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 text-gray-400 text-sm">
                Nenhum projeto com data de entrega definida
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lista de Projetos */}
      {/* Cabeçalho de colunas com ordenação */}
      <div className="sticky top-[56px] z-10 bg-gray-100 border rounded-md px-3 py-2 mb-2 grid grid-cols-[2fr_.8fr_.8fr_1fr_1fr_1fr_1fr_.8fr_1fr_1fr] gap-2 text-xs font-medium text-gray-700">
        <button 
          onClick={() => ordenarProjetos('cliente')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors text-left"
        >
          Cliente / Projeto
          {ordenacao.campo === 'cliente' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('produto')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors text-left"
        >
          Produto
          {ordenacao.campo === 'produto' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('consultor')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors text-left"
        >
          Consultor
          {ordenacao.campo === 'consultor' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('setup')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Setup
          {ordenacao.campo === 'setup' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('teste_unitario')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Teste Unit.
          {ordenacao.campo === 'teste_unitario' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('teste_integrado')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Teste Integ.
          {ordenacao.campo === 'teste_integrado' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('golive')}
          className="flex items-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Go Live
          {ordenacao.campo === 'golive' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('dias')}
          className="flex items-center justify-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Dias rest.
          {ordenacao.campo === 'dias' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('status')}
          className="flex items-center justify-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Status
          {ordenacao.campo === 'status' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
        
        <button 
          onClick={() => ordenarProjetos('percentual')}
          className="flex items-center justify-center gap-1 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
        >
          Percentual
          {ordenacao.campo === 'percentual' ? (
            ordenacao.direcao === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
          ) : <ArrowUpDown className="w-3 h-3 opacity-30" />}
        </button>
      </div>

      <div className="space-y-2">
        {projetosFiltrados.map(projeto => {
          const status = calcularStatus(projeto);
          const diasRestantes = calcularDiasRestantes(projeto.data_golive);
          const corFarol = obterCorFarol(diasRestantes);
          const prog = Math.round(Number(projeto.progresso_geral || 0));

          return (
            <div key={projeto.id} className="bg-white rounded-md border px-3 py-2 grid grid-cols-[2fr_.8fr_.8fr_1fr_1fr_1fr_1fr_.8fr_1fr_1fr] gap-2 items-center" style={{ borderLeftColor: gerarCorConsultor(projeto.consultor || "Sem consultor"), borderLeftWidth: "4px" }}>
              {/* Cliente / Projeto */}
              <button
                onClick={() => onAbrirProjeto(projeto.id)}
                className="text-left hover:bg-gray-50 rounded px-2 py-1 transition-colors"
                title="Abrir projeto"
              >
                <div className="text-sm font-semibold text-gray-900 truncate">{projeto.cliente || "Não definido"}</div>
                <div className="text-xs text-gray-600 truncate">{projeto.nome || "Sem nome"}</div>
              </button>

              {/* Produto */}
              <div className="text-xs text-gray-700 truncate px-2 py-1">
                {projeto.produto || "-"}
              </div>

              {/* Consultor */}
              <div className="text-xs truncate px-2 py-1 font-semibold" style={{ color: gerarCorConsultor(projeto.consultor || "Sem consultor") }}>
                {projeto.consultor ? `👤 ${projeto.consultor}` : "-"}
              </div>

              {/* Datas */}
              <input
                type="date"
                value={projeto.data_setup || ""}
                onChange={e => atualizarData(projeto.id, "data_setup", e.target.value)}
                className="w-full text-xs border rounded px-2 py-1"
              />
              <input
                type="date"
                value={projeto.data_teste_unitario || ""}
                onChange={e => atualizarData(projeto.id, "data_teste_unitario", e.target.value)}
                className="w-full text-xs border rounded px-2 py-1"
              />
              <input
                type="date"
                value={projeto.data_teste_integrado || ""}
                onChange={e => atualizarData(projeto.id, "data_teste_integrado", e.target.value)}
                className="w-full text-xs border rounded px-2 py-1"
              />
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={projeto.data_golive || ""}
                  onChange={e => atualizarData(projeto.id, "data_golive", e.target.value)}
                  className="w-full text-xs border rounded px-2 py-1"
                />
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${corFarol}`} title="Farol por data" />
              </div>

              {/* Dias restantes */}
              <div className="text-center text-sm font-semibold text-gray-900">{diasRestantes !== null ? diasRestantes : "-"}</div>

              {/* Status */}
              <button
                onClick={() => toggleGolive(projeto.id, projeto.golive_concluido || false)}
                className={`mx-auto text-xs px-2 py-1 rounded border min-w-[88px] transition-colors ${
                  projeto.golive_concluido ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                }`}
                title={status}
              >
                {projeto.golive_concluido ? "✓ Concluído" : status}
              </button>

              {/* Percentual final */}
              <div className="text-center text-sm font-semibold text-gray-900">{prog}%</div>
            </div>
          );
        })}

        {projetosFiltrados.length === 0 && (
          <div className="text-center py-12 text-gray-500 bg-white rounded-lg border">
            Nenhum projeto encontrado com os filtros selecionados
          </div>
        )}
      </div>
    </div>
  );
}