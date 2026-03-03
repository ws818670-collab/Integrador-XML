import { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, getDocs } from "firebase/firestore";
import { normalizarProduto } from "../utils/normalize";
import type { Projeto } from "../types/projeto";
import { BarChart, XAxis, YAxis, Tooltip, Bar, CartesianGrid, ResponsiveContainer } from "recharts";

export default function RelatorioGeral() {
  const [projetos, setProjetos] = useState<Projeto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    async function carregarProjetos() {
      try {
        const snap = await getDocs(collection(db, "projetos"));
        setProjetos(
          snap.docs
            .map(d => ({ id: d.id, ...d.data() } as Projeto))
            .sort((a, b) => a.nome?.localeCompare(b.nome || "") || 0)
        );
      } catch (err) {
        console.error("Erro ao carregar projetos:", err);
        setError("Erro ao carregar dados");
      } finally {
        setLoading(false);
      }
    }
    carregarProjetos();
  }, []);

  if (loading) return <div className="text-center">Carregando...</div>;
  if (error) return <div className="text-center text-red-500">{error}</div>;

  // Agrupar por produto
  const porProduto = projetos.reduce((acc: { [key: string]: Projeto[] }, p) => {
    const produto = normalizarProduto(p.produto || "");
    if (!acc[produto]) acc[produto] = [];
    acc[produto].push(p);
    return acc;
  }, {});

  // Dados para o gráfico
  const chartData = Object.entries(porProduto).map(([produto, lista]) => ({
    produto,
    quantidade: lista.length,
    progresso_medio: Math.round(
      lista.reduce((acc, p) => acc + (p.progresso_geral || 0), 0) / lista.length
    ),
    concluidos: lista.filter(p => p.concluido).length,
  }));

  // Estatísticas gerais
  const total = projetos.length;
  const concluidos = projetos.filter(p => p.concluido).length;
  const emAndamento = total - concluidos;
  const progressoGeral =
    Math.round(
      projetos.reduce((acc, p) => acc + (p.progresso_geral || 0), 0) / Math.max(1, total)
    ) || 0;

  return (
    <div className="max-w-6xl mx-auto px-4">
      <h1 className="text-2xl font-bold mb-8">Relatório Geral</h1>

      {/* Cards com resumo */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Total de Projetos</h3>
          <p className="text-2xl font-bold">{total}</p>
        </div>

        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Em Andamento</h3>
          <p className="text-2xl font-bold text-blue-600">{emAndamento}</p>
        </div>

        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Concluídos</h3>
          <p className="text-2xl font-bold text-green-600">{concluidos}</p>
        </div>

        <div className="bg-white p-4 rounded-lg shadow-sm border">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Progresso Geral</h3>
          <p className="text-2xl font-bold text-purple-600">{progressoGeral}%</p>
        </div>
      </div>

      {/* Gráfico de barras */}
      <div className="bg-white p-4 rounded-lg shadow-sm border mb-8">
        <h2 className="text-lg font-medium mb-4">Progresso por Produto</h2>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="produto" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="progresso_medio" name="Progresso Médio" fill="#8884d8" />
              <Bar dataKey="quantidade" name="Quantidade" fill="#82ca9d" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabela detalhada */}
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="px-4 py-2">Produto</th>
              <th className="px-4 py-2 text-right">Projetos</th>
              <th className="px-4 py-2 text-right">Concluídos</th>
              <th className="px-4 py-2 text-right">Progresso Médio</th>
            </tr>
          </thead>
          <tbody>
            {chartData.map(({ produto, quantidade, concluidos, progresso_medio }) => (
              <tr key={produto} className="border-b last:border-b-0">
                <td className="px-4 py-2">{produto}</td>
                <td className="px-4 py-2 text-right">{quantidade}</td>
                <td className="px-4 py-2 text-right">{concluidos}</td>
                <td className="px-4 py-2 text-right">{progresso_medio}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
