import { useState, useEffect, useMemo } from "react";
import ToggleSwitch from "./ToggleSwitch";
import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp, Plus, Pencil, X } from "lucide-react";
import type { Fase, Sub, Tarefa } from "../utils/progresso";
import { progressoFase, progressoProjeto, progressoTarefa } from "../utils/progresso";
import { recomputeFromFase } from "../services/progressoPersist";
import SubtarefaItem from "./SubtarefaItem";
import { db } from "../firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import { adicionarNovaFase, adicionarNovaSubtarefa, adicionarNovaTarefa } from "../utils/adicionarFaseSubtarefa";
import { exportarStatusReportPPT } from "../utils/exportarStatusReportPPT";

interface Props {
  projetoId: string;
  onVoltar: () => void;
}

export default function ProjectDashboard({ projetoId, onVoltar }: Props) {
  const [projeto, setProjeto] = useState<any>(null);
  const [fases, setFases] = useState<Fase[]>([]);
  const [fasesAbertas, setFasesAbertas] = useState<Set<string>>(new Set());
  const [tarefasCarregadas, setTarefasCarregadas] = useState<Set<string>>(new Set());
  const [tarefasAbertas, setTarefasAbertas] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  // Edição de dados do projeto (nome/cliente)
  const [editandoProjeto, setEditandoProjeto] = useState(false);
  const [editNome, setEditNome] = useState("");
  const [editCliente, setEditCliente] = useState("");
  const [editConsultor, setEditConsultor] = useState("");
  
  // Estados para modais
  const [showModalNovaFase, setShowModalNovaFase] = useState(false);
  const [showModalNovaTarefa, setShowModalNovaTarefa] = useState(false);
  const [showModalNovaSubtarefa, setShowModalNovaSubtarefa] = useState(false);
  const [tarefaContext, setTarefaContext] = useState<{ faseId: string } | null>(null);
  const [subtarefaContext, setSubtarefaContext] = useState<{ faseId: string; tarefaId: string } | null>(null);
  const [dadosNovaFase, setDadosNovaFase] = useState({ nome: "", descricao: "" });
  const [dadosNovaTarefa, setDadosNovaTarefa] = useState({ titulo: "", descricao: "" });
  const [dadosNovaSubtarefa, setDadosNovaSubtarefa] = useState({
    titulo: "",
    tipo: "check" as "check" | "select" | "custom",
    opcoes: [] as string[],
    novaOpcao: "",
  });
  const [criando, setCriando] = useState(false);

  // Load project metadata and phase headers only (lazy load tasks/subtasks)
  useEffect(() => {
    console.log("[ProjectDashboard] Iniciando carregamento rápido para projetoId:", projetoId);
    let cancelled = false;
    setLoading(true);

    const timeoutId = setTimeout(() => {
      if (!cancelled) {
        console.error("⏱️ Timeout: carregamento demorou mais de 90 segundos");
        setError("Firebase está respondendo muito lentamente. Verifique sua conexão de internet e tente recarregar a página.");
        setLoading(false);
      }
    }, 90000);

    async function carregarProjetoRapido() {
      try {
        console.log("[ProjectDashboard] 1/2 Carregando projeto...");
        const projetoRef = doc(db, "projetos", projetoId);
        const snap = await getDoc(projetoRef);
        if (!snap.exists()) {
          console.error("[ProjectDashboard] Projeto não encontrado!");
          throw new Error("Projeto não encontrado");
        }
        console.log("[ProjectDashboard] ✓ Projeto carregado");
        if (cancelled) return;
        setProjeto({ id: snap.id, ...snap.data() });

        console.log("[ProjectDashboard] 2/2 Carregando headers das fases...");
        const fasesSnap = await getDocs(collection(projetoRef, "fases"));
        const fasesHeaders = fasesSnap.docs.map(d => ({
          id: d.id,
          ...d.data(),
          tarefas: [], // Lazy load
        })) as Fase[];
        if (cancelled) return;
        setFases(fasesHeaders.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));
        console.log("✅ Carregamento rápido concluído:", fasesHeaders.length, "fases");
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.error("❌ Erro ao carregar projeto:", err);
        setError(err instanceof Error ? err.message : "Erro ao carregar dados do projeto");
        setLoading(false);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    carregarProjetoRapido();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [projetoId]);

  // Sincroniza campos de edição quando o projeto carrega/troca
  useEffect(() => {
    if (projeto) {
      setEditNome(projeto.nome || "");
      setEditCliente(projeto.cliente || "");
      setEditConsultor((projeto as any).consultor || "");
    }
  }, [projeto?.id]);

  // Load tasks when phase is expanded
  const carregarTarefas = async (faseId: string) => {
    try {
      const tarefasSnap = await getDocs(
        collection(db, "projetos", projetoId, "fases", faseId, "tarefas")
      );
      const tarefas = tarefasSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      })) as Tarefa[];

      // Carregar subtarefas de todas as tarefas para cálculo de progresso
      const tarefasComSubs = await Promise.all(
        tarefas.map(async (tarefa) => {
          try {
            const subsSnap = await getDocs(
              collection(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefa.id!, "subtarefas")
            );
            const subs = subsSnap.docs.map(d => ({
              id: d.id,
              ...d.data(),
            })) as Sub[];

            // Garantir opções padrão para select
            for (const sub of subs) {
              if (sub.tipo === "select") {
                const anyOps = sub.opcoes as any;
                const hasOps = Array.isArray(anyOps) && anyOps.length > 0;
                if (!hasOps) {
                  (sub as any).opcoes = ["Pendente", "Em andamento", "Realizado"];
                }
              }
            }

            return {
              ...tarefa,
              subtarefas: subs.sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
            };
          } catch (err) {
            console.error(`Erro ao carregar subtarefas da tarefa ${tarefa.id}:`, err);
            return tarefa;
          }
        })
      );

      setFases(prev =>
        prev.map(f =>
          f.id === faseId
            ? { ...f, tarefas: tarefasComSubs.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)) }
            : f
        )
      );
    } catch (err) {
      console.error("Erro ao carregar tarefas:", err);
      setError("Erro ao carregar tarefas da fase");
    }
  };

  // Load subtasks when task is expanded
  const carregarSubtarefas = async (faseId: string, tarefaId: string) => {
    try {
      const subsSnap = await getDocs(
        collection(
          db,
          "projetos",
          projetoId,
          "fases",
          faseId,
          "tarefas",
          tarefaId,
          "subtarefas"
        )
      );
      const subs = subsSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      })) as Sub[];

      // Garantir opções padrão para select quando necessário
      for (const sub of subs) {
        if (sub.tipo === "select") {
          const anyOps = sub.opcoes as any;
          const hasOps = Array.isArray(anyOps) && anyOps.length > 0;
          if (!hasOps) {
            (sub as any).opcoes = ["Pendente", "Em andamento", "Realizado"];
          }
        }
      }

      setFases(prev =>
        prev.map(f =>
          f.id === faseId
            ? {
                ...f,
                tarefas: f.tarefas?.map(t =>
                  t.id === tarefaId
                    ? {
                        ...t,
                        subtarefas: subs.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)),
                      }
                    : t
                ),
              }
            : f
        )
      );
    } catch (err) {
      console.error("Erro ao carregar subtarefas:", err);
      setError("Erro ao carregar itens da tarefa");
    }
  };

  // Toggle phase expansion
  const toggleFase = async (faseId: string) => {
    const isOpen = fasesAbertas.has(faseId);
    if (isOpen) {
      fasesAbertas.delete(faseId);
      setFasesAbertas(new Set(fasesAbertas));
    } else {
      setFasesAbertas(new Set([...fasesAbertas, faseId]));
      if (!tarefasCarregadas.has(faseId)) {
        try {
          await carregarTarefas(faseId);
          setTarefasCarregadas(prev => new Set([...prev, faseId]));
        } catch (e) {
          console.error("Erro ao carregar tarefas da fase", faseId, e);
        }
      }
    }
  };

  // Toggle task expansion
  const toggleTarefa = async (faseId: string, tarefaId: string) => {
    const key = `${faseId}/${tarefaId}`;
    const isOpen = tarefasAbertas.has(key);
    if (isOpen) {
      tarefasAbertas.delete(key);
      setTarefasAbertas(new Set(tarefasAbertas));
    } else {
      setTarefasAbertas(new Set([...tarefasAbertas, key]));
      const fase = fases.find(f => f.id === faseId);
      const tarefa = fase?.tarefas?.find(t => t.id === tarefaId);
      if (!tarefa?.subtarefas) {
        await carregarSubtarefas(faseId, tarefaId);
      }
    }
  };

  // Update subtask and recalculate progress
  const handleUpdateSub = async (
    faseId: string,
    tarefaId: string,
    subId: string,
    updates: Partial<Sub>
  ) => {
    try {
      await updateDoc(
        doc(
          db,
          "projetos",
          projetoId,
          "fases",
          faseId,
          "tarefas",
          tarefaId,
          "subtarefas",
          subId
        ),
        updates
      );

      // Update local state
      setFases(prev =>
        prev.map(f =>
          f.id === faseId
            ? {
                ...f,
                tarefas: f.tarefas?.map(t =>
                  t.id === tarefaId
                    ? {
                        ...t,
                        subtarefas: t.subtarefas?.map(s =>
                          s.id === subId ? { ...s, ...updates } : s
                        ),
                      }
                    : t
                ),
              }
            : f
        )
      );

      // Recalculate progress
      await recomputeFromFase(projetoId, faseId);

      // Recarregar dados atualizados do Firestore para refletir o progresso
      const projetoRef = doc(db, "projetos", projetoId);
      const projetoSnap = await getDoc(projetoRef);
      if (projetoSnap.exists()) {
        setProjeto({ id: projetoSnap.id, ...projetoSnap.data() });
      }

      // Recarregar a fase atualizada com o novo progresso
      const faseRef = doc(db, "projetos", projetoId, "fases", faseId);
      const faseSnap = await getDoc(faseRef);
      if (faseSnap.exists()) {
        setFases(prev =>
          prev.map(f =>
            f.id === faseId
              ? { ...f, progresso_fase: (faseSnap.data() as any).progresso_fase }
              : f
          )
        );
      }
    } catch (err) {
      console.error("Erro ao atualizar item:", err);
      setError("Erro ao salvar alteração");
    }
  };

  // Criar nova fase
  const handleCriarNovaFase = async () => {
    if (!dadosNovaFase.nome.trim()) {
      alert("Por favor, preencha o nome da fase.");
      return;
    }

    try {
      setCriando(true);
      const novaFaseId = await adicionarNovaFase(
        projetoId,
        dadosNovaFase.nome,
        dadosNovaFase.descricao
      );

      // Recalcular progresso do projeto
      await recomputeFromFase(projetoId, novaFaseId);

      alert(`Fase "${dadosNovaFase.nome}" criada com sucesso!`);
      
      // Fechar modal e limpar dados
      setShowModalNovaFase(false);
      setDadosNovaFase({ nome: "", descricao: "" });

      // Recarregar projeto e fases
      const projetoRef = doc(db, "projetos", projetoId);
      const snap = await getDoc(projetoRef);
      if (snap.exists()) {
        setProjeto({ id: snap.id, ...snap.data() });
      }

      const fasesSnap = await getDocs(collection(projetoRef, "fases"));
      const fases = fasesSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      })) as Fase[];
      setFases(fases.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));
    } catch (err) {
      console.error("Erro ao criar fase:", err);
      alert("Erro ao criar fase. Verifique o console para mais detalhes.");
    } finally {
      setCriando(false);
    }
  };

  // Criar nova subtarefa
  const handleCriarNovaSubtarefa = async () => {
    if (!dadosNovaSubtarefa.titulo.trim()) {
      alert("Por favor, preencha o título da subtarefa.");
      return;
    }

    if (!subtarefaContext) {
      alert("Erro: Contexto da subtarefa não encontrado.");
      return;
    }

    try {
      setCriando(true);
      
      // Determinar tipo final e opções
      let tipoFinal: "check" | "select" = dadosNovaSubtarefa.tipo === "check" ? "check" : "select";
      let opcoesFinal: string[] = [];
      
      if (dadosNovaSubtarefa.tipo === "select") {
        // Usar opções padrão
        opcoesFinal = ["Pendente", "Em andamento", "Realizado"];
      } else if (dadosNovaSubtarefa.tipo === "custom") {
        // Usar opções personalizadas
        tipoFinal = "select";
        opcoesFinal = dadosNovaSubtarefa.opcoes;
      }
      
      const novaSubId = await adicionarNovaSubtarefa(
        projetoId,
        subtarefaContext.faseId,
        subtarefaContext.tarefaId,
        {
          titulo: dadosNovaSubtarefa.titulo,
          tipo: tipoFinal,
          opcoes: opcoesFinal,
        }
      );

      // Recalcular progresso da fase e projeto
      await recomputeFromFase(projetoId, subtarefaContext.faseId);

      alert(`Subtarefa "${dadosNovaSubtarefa.titulo}" criada com sucesso!`);
      
      // Fechar modal e limpar dados
      setShowModalNovaSubtarefa(false);
      setDadosNovaSubtarefa({ titulo: "", tipo: "check", opcoes: [], novaOpcao: "" });
      setSubtarefaContext(null);

      // Recarregar projeto, fases e subtarefas
      const projetoRef = doc(db, "projetos", projetoId);
      const snap = await getDoc(projetoRef);
      if (snap.exists()) {
        setProjeto({ id: snap.id, ...snap.data() });
      }

      const fasesSnap = await getDocs(collection(projetoRef, "fases"));
      const fasesAtualizadas = fasesSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      })) as Fase[];
      setFases(fasesAtualizadas.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));

      // Recarregar subtarefas da tarefa
      await carregarSubtarefas(subtarefaContext.faseId, subtarefaContext.tarefaId);
    } catch (err) {
      console.error("Erro ao criar subtarefa:", err);
      alert("Erro ao criar subtarefa. Verifique o console para mais detalhes.");
    } finally {
      setCriando(false);
    }
  };

  // Criar nova tarefa
  const handleCriarNovaTarefa = async () => {
    if (!dadosNovaTarefa.titulo.trim()) {
      alert("Por favor, preencha o título da tarefa.");
      return;
    }

    if (!tarefaContext) {
      alert("Erro: Contexto da tarefa não encontrado.");
      return;
    }

    try {
      setCriando(true);
      
      const novaTarefaId = await adicionarNovaTarefa(
        projetoId,
        tarefaContext.faseId,
        dadosNovaTarefa.titulo,
        dadosNovaTarefa.descricao
      );

      // Recalcular progresso da fase e projeto
      await recomputeFromFase(projetoId, tarefaContext.faseId);

      alert(`Tarefa "${dadosNovaTarefa.titulo}" criada com sucesso!`);
      
      // Fechar modal e limpar dados
      setShowModalNovaTarefa(false);
      setDadosNovaTarefa({ titulo: "", descricao: "" });
      setTarefaContext(null);

      // Recarregar projeto e fases
      const projetoRef = doc(db, "projetos", projetoId);
      const snap = await getDoc(projetoRef);
      if (snap.exists()) {
        setProjeto({ id: snap.id, ...snap.data() });
      }

      const fasesSnap = await getDocs(collection(projetoRef, "fases"));
      const fasesAtualizadas = fasesSnap.docs.map(d => ({
        id: d.id,
        ...d.data(),
      })) as Fase[];
      setFases(fasesAtualizadas.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));

      // Recarregar tarefas da fase
      await carregarTarefas(tarefaContext.faseId);
    } catch (err) {
      console.error("Erro ao criar tarefa:", err);
      alert("Erro ao criar tarefa. Verifique o console para mais detalhes.");
    } finally {
      setCriando(false);
    }
  };

  // Mover fase para cima/baixo (ajusta campo 'ordem')
  const handleMoverFase = async (
    faseId: string,
    direction: "up" | "down"
  ) => {
    const ordenadas = [...fases].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    const idx = ordenadas.findIndex(f => f.id === faseId);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ordenadas.length) return;

    const atual = ordenadas[idx];
    const vizinha = ordenadas[targetIdx];
    const ordemAtual = atual.ordem || idx + 1;
    const ordemVizinha = vizinha.ordem || targetIdx + 1;

    // Persistir no Firestore (swap)
    await Promise.all([
      updateDoc(doc(db, "projetos", projetoId, "fases", atual.id!), { ordem: ordemVizinha }),
      updateDoc(doc(db, "projetos", projetoId, "fases", vizinha.id!), { ordem: ordemAtual }),
    ]);

    // Atualizar estado local
    setFases(prev => prev.map(f =>
      f.id === atual.id ? { ...f, ordem: ordemVizinha } : f.id === vizinha.id ? { ...f, ordem: ordemAtual } : f
    ).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)));
  };

  // Mover tarefa para cima/baixo (ajusta campo 'ordem')
  const handleMoverTarefa = async (
    faseId: string,
    tarefaId: string,
    direction: "up" | "down"
  ) => {
    const fase = fases.find(f => f.id === faseId);
    if (!fase?.tarefas || fase.tarefas.length === 0) return;
    const ordenadas = [...fase.tarefas].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    const idx = ordenadas.findIndex(t => t.id === tarefaId);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ordenadas.length) return;

    const atual = ordenadas[idx];
    const vizinha = ordenadas[targetIdx];
    const ordemAtual = atual.ordem || idx + 1;
    const ordemVizinha = vizinha.ordem || targetIdx + 1;

    // Persistir no Firestore (swap)
    await Promise.all([
      updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", atual.id!), { ordem: ordemVizinha }),
      updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", vizinha.id!), { ordem: ordemAtual }),
    ]);

    // Atualizar estado local reatribuindo as ordens
    setFases(prev => prev.map(f => {
      if (f.id !== faseId) return f;
      const novas = (f.tarefas || []).map(t =>
        t.id === atual.id ? { ...t, ordem: ordemVizinha } : t.id === vizinha.id ? { ...t, ordem: ordemAtual } : t
      ).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
      return { ...f, tarefas: novas } as any;
    }));
  };

  // Mover subtarefa (swap de 'ordem')
  const handleMoverSubtarefa = async (
    faseId: string,
    tarefaId: string,
    subId: string,
    direction: "up" | "down"
  ) => {
    const fase = fases.find(f => f.id === faseId);
    const tarefa = fase?.tarefas?.find(t => t.id === tarefaId);
    if (!tarefa?.subtarefas || tarefa.subtarefas.length === 0) return;
    const ordenadas = [...tarefa.subtarefas].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    const idx = ordenadas.findIndex(s => s.id === subId);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ordenadas.length) return;

    const atual = ordenadas[idx];
    const vizinha = ordenadas[targetIdx];
    const ordemAtual = atual.ordem || idx + 1;
    const ordemVizinha = vizinha.ordem || targetIdx + 1;

    await Promise.all([
      updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas", atual.id!), { ordem: ordemVizinha }),
      updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas", vizinha.id!), { ordem: ordemAtual }),
    ]);

    // Atualiza estado local
    setFases(prev => prev.map(f => {
      if (f.id !== faseId) return f;
      return {
        ...f,
        tarefas: (f.tarefas || []).map(t => {
          if (t.id !== tarefaId) return t;
          const novasSubs = (t.subtarefas || []).map(s =>
            s.id === atual.id ? { ...s, ordem: ordemVizinha } : s.id === vizinha.id ? { ...s, ordem: ordemAtual } : s
          ).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
          return { ...t, subtarefas: novasSubs };
        }),
      } as any;
    }));
  };

  // Selecionar opção (por label) para subtarefa tipo select
  const handleSelecionarOpcao = async (
    faseId: string,
    tarefaId: string,
    subId: string,
    label: string
  ) => {
    try {
      // Persist selected value on the sub-document
      await updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas", subId), {
        valor: label,
      });

      // Update local state
      setFases(prev => prev.map(f =>
        f.id === faseId ? {
          ...f,
          tarefas: f.tarefas?.map(t => t.id === tarefaId ? {
            ...t,
            subtarefas: t.subtarefas?.map(s => s.id === subId ? { ...s, valor: label } : s)
          } : t)
        } : f
      ));

      // Recalculate progress
      await recomputeFromFase(projetoId, faseId);

      // Recarregar dados atualizados do Firestore para refletir o progresso
      const projetoRef = doc(db, "projetos", projetoId);
      const projetoSnap = await getDoc(projetoRef);
      if (projetoSnap.exists()) {
        setProjeto({ id: projetoSnap.id, ...projetoSnap.data() });
      }

      // Recarregar a fase atualizada com o novo progresso
      const faseRef = doc(db, "projetos", projetoId, "fases", faseId);
      const faseSnap = await getDoc(faseRef);
      if (faseSnap.exists()) {
        setFases(prev =>
          prev.map(f =>
            f.id === faseId
              ? { ...f, progresso_fase: (faseSnap.data() as any).progresso_fase }
              : f
          )
        );
      }
    } catch (err) {
      console.error("Erro ao alterar seleção:", err);
      setError("Erro ao salvar seleção");
    }
  };

  // Editar tarefa (título/descrição simples via prompt)
  const handleEditarTarefa = async (faseId: string, tarefaId: string) => {
    const fase = fases.find(f => f.id === faseId);
    const tarefa = fase?.tarefas?.find(t => t.id === tarefaId);
    if (!tarefa) return;
    const novoTitulo = window.prompt("Novo título da tarefa:", tarefa.titulo || "");
    if (novoTitulo === null) return;
    const novaDescricao = window.prompt("Nova descrição da tarefa (opcional):", (tarefa as any).descricao || "");
    try {
      await updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId), {
        titulo: novoTitulo,
        descricao: novaDescricao || "",
      });
      setFases(prev => prev.map(f => f.id === faseId ? {
        ...f,
        tarefas: f.tarefas?.map(t => t.id === tarefaId ? { ...t, titulo: novoTitulo, descricao: novaDescricao || "" } : t)
      } : f));
    } catch (e) {
      console.error("Erro ao editar tarefa:", e);
    }
  };

  // Excluir tarefa (e suas subtarefas)
  const handleExcluirTarefa = async (faseId: string, tarefaId: string) => {
    if (!window.confirm("Tem certeza que deseja excluir esta tarefa e suas subtarefas?")) return;
    try {
      const subsSnap = await getDocs(collection(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas"));
      await Promise.all(subsSnap.docs.map(s => deleteDoc(s.ref)));
      await deleteDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId));

      setFases(prev => prev.map(f => f.id === faseId ? {
        ...f,
        tarefas: (f.tarefas || []).filter(t => t.id !== tarefaId)
      } : f));

      await recomputeFromFase(projetoId, faseId);
    } catch (e) {
      console.error("Erro ao excluir tarefa:", e);
    }
  };

  // Editar subtarefa (título)
  const handleEditarSubtarefa = async (faseId: string, tarefaId: string, subId: string) => {
    const fase = fases.find(f => f.id === faseId);
    const tarefa = fase?.tarefas?.find(t => t.id === tarefaId);
    const sub = tarefa?.subtarefas?.find(s => s.id === subId);
    if (!sub) return;
    const novoTitulo = window.prompt("Novo título da subtarefa:", sub.titulo || "");
    if (novoTitulo === null) return;
    try {
      await updateDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas", subId), {
        titulo: novoTitulo,
      });
      setFases(prev => prev.map(f => f.id === faseId ? {
        ...f,
        tarefas: f.tarefas?.map(t => t.id === tarefaId ? {
          ...t,
          subtarefas: t.subtarefas?.map(s => s.id === subId ? { ...s, titulo: novoTitulo } : s)
        } : t)
      } : f));
    } catch (e) {
      console.error("Erro ao editar subtarefa:", e);
    }
  };

  // Excluir subtarefa
  const handleExcluirSubtarefa = async (faseId: string, tarefaId: string, subId: string) => {
    if (!window.confirm("Excluir esta subtarefa?")) return;
    try {
      await deleteDoc(doc(db, "projetos", projetoId, "fases", faseId, "tarefas", tarefaId, "subtarefas", subId));
      setFases(prev => prev.map(f => f.id === faseId ? {
        ...f,
        tarefas: f.tarefas?.map(t => t.id === tarefaId ? {
          ...t,
          subtarefas: (t.subtarefas || []).filter(s => s.id !== subId)
        } : t)
      } : f));
      await recomputeFromFase(projetoId, faseId);
    } catch (e) {
      console.error("Erro ao excluir subtarefa:", e);
    }
  };

  console.log("[ProjectDashboard] Render - loading:", loading, "error:", error, "projeto:", !!projeto, "fases:", fases.length, fases);
  
  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="text-center text-xl">Carregando projeto...</div></div>;
  if (error) return <div className="flex items-center justify-center min-h-screen"><div className="text-center text-red-500 text-xl">{error}</div></div>;
  if (!projeto) return <div className="flex items-center justify-center min-h-screen"><div className="text-center text-xl">Projeto não encontrado</div></div>;

  console.log("[ProjectDashboard] Projeto carregado, renderizando", fases.length, "fases");
  const progresso = progressoProjeto(fases);
  const corProjeto = progresso < 33 ? "from-rose-500 to-red-500" : progresso < 66 ? "from-amber-500 to-yellow-500" : "from-emerald-500 to-green-500";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-gray-100 to-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={onVoltar}
            className="btn-ghost mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>

        <div className="card">
          <div className="p-6">
            <div className="flex items-start justify-between gap-6">
              <div className="flex-1">
                {!editandoProjeto ? (
                  <>
                    <div className="flex items-start gap-4 mb-4">
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30 shrink-0">
                        <span className="text-2xl font-bold text-white">{projeto.nome?.charAt(0) || "P"}</span>
                      </div>
                      <div className="flex-1">
                        <h1 className="text-3xl font-bold text-gray-900 mb-2">{projeto.nome}</h1>
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-gray-500">Cliente:</span>
                            <span className="badge-primary">{projeto.cliente}</span>
                          </div>
                          {(projeto as any).consultor && (
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-gray-500">Consultor:</span>
                              <span className="badge badge-primary">{(projeto as any).consultor}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => setEditandoProjeto(true)}
                      className="btn-secondary"
                      aria-label="Editar dados do projeto"
                    >
                      <Pencil className="w-4 h-4" />
                      Editar informações
                    </button>
                  </>
                ) : (
                  <div className="bg-gray-50 p-4 rounded-xl border-2 border-gray-200">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Nome do projeto</label>
                        <input
                          className="input-modern"
                          value={editNome}
                          onChange={e => setEditNome(e.target.value)}
                          placeholder="Informe o nome do projeto"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Cliente</label>
                        <input
                          className="input-modern"
                          value={editCliente}
                          onChange={e => setEditCliente(e.target.value)}
                          placeholder="Informe o nome do cliente"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Consultor</label>
                        <input
                          className="input-modern"
                          value={editConsultor}
                          onChange={e => setEditConsultor(e.target.value)}
                          placeholder="Nome do consultor responsável"
                        />
                      </div>
                    </div>
                    <div className="mt-4 flex gap-3">
                      <button
                        onClick={async () => {
                          const novoNome = editNome.trim();
                          const novoCliente = editCliente.trim();
                          const novoConsultor = editConsultor.trim();
                          if (!novoNome || !novoCliente) {
                            setError("Preencha nome e cliente");
                            return;
                          }
                          try {
                            await updateDoc(doc(db, "projetos", projetoId), {
                              nome: novoNome,
                              cliente: novoCliente,
                              consultor: novoConsultor || null,
                              atualizado_em: new Date().toISOString(),
                            });
                          setProjeto((prev: any) => ({
                            ...prev,
                            nome: novoNome,
                            cliente: novoCliente,
                            consultor: novoConsultor || null,
                            atualizado_em: new Date().toISOString(),
                          }));
                          setEditandoProjeto(false);
                          setError(undefined);
                        } catch (err) {
                          console.error("Erro ao salvar nome/cliente:", err);
                          setError("Erro ao salvar alterações do projeto");
                        }
                      }}
                      className="btn btn-success"
                    >
                      Salvar
                    </button>
                    <button
                      onClick={() => {
                        setEditNome(projeto.nome || "");
                        setEditCliente(projeto.cliente || "");
                        setEditConsultor((projeto as any).consultor || "");
                        setEditandoProjeto(false);
                        setError(undefined);
                      }}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Progress bar modernizado */}
            <div className="w-72 shrink-0">
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 p-5 rounded-xl border-2 border-gray-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-gray-600 uppercase tracking-wide">Progresso Geral</span>
                  <span className="text-2xl font-bold text-gray-900">{progresso}%</span>
                </div>
                <div className="progress-bar h-4">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      progresso < 33 ? 'bg-gradient-to-r from-red-500 to-rose-500' :
                      progresso < 66 ? 'bg-gradient-to-r from-amber-500 to-yellow-500' :
                      'bg-gradient-to-r from-emerald-500 to-green-500'
                    }`}
                    style={{ width: `${progresso}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-2 text-center">
                  {progresso === 100 ? '✓ Projeto concluído' : `${100 - progresso}% restante`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>

        {/* Botões de ação + Exportação Status Report */}
        <div className="mb-6 flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setShowModalNovaFase(true)}
              className="btn border border-emerald-500 text-emerald-700 bg-white/80 hover:bg-emerald-50 shadow-sm"
            >
              <Plus className="w-5 h-5" />
              <span>Nova Fase</span>
            </button>
          </div>

          {/* Seletor de período para exportação */}
          <PeriodoExportacao projeto={projeto} fases={fases} />
        </div>

        {/* Phases */}
        <div className="space-y-5">
          {fases.map((fase, faseIndex) => {
            const isOpen = fasesAbertas.has(fase.id!);
            // Sempre exibir o progresso salvo no Firestore, nunca um cálculo local desatualizado
            const pf = typeof fase.progresso_fase === 'number' ? fase.progresso_fase : 0;
            const canUpFase = faseIndex > 0;
            const canDownFase = faseIndex < fases.length - 1;

            return (
              <div
                key={fase.id}
                className="card overflow-hidden"
              >
              {/* Phase header modernizado */}
              <div className="flex items-center gap-2 bg-gradient-to-r from-slate-50 via-gray-50 to-slate-50 border-b border-gray-100">
                <button
                  onClick={() => toggleFase(fase.id!)}
                  className="flex-1 px-6 py-4 flex items-center justify-between hover:bg-white/70 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      isOpen ? 'bg-blue-500 shadow-lg shadow-blue-500/30' : 'bg-gray-200 group-hover:bg-blue-100'
                    }`}>
                      {isOpen ? (
                        <ChevronDown className="w-5 h-5 text-white" />
                      ) : (
                        <ChevronRight className="w-5 h-5 text-gray-600" />
                      )}
                    </div>
                    <div className="text-left">
                      <h3 className="text-lg font-bold text-gray-900">{fase.nome}</h3>
                      {fase.descricao && (
                        <p className="text-sm text-gray-500 mt-0.5">{fase.descricao}</p>
                      )}
                    </div>
                  </div>

                  {/* Phase progress */}
                  <div className="flex items-center gap-6">
                    <div className="w-48 text-right">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">Progresso</span>
                        <span className="text-sm font-bold text-gray-900">{pf}%</span>
                      </div>
                      <div className="progress-bar h-3">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${pf < 33 ? 'bg-gradient-to-r from-red-500 to-rose-500' : pf < 66 ? 'bg-gradient-to-r from-amber-500 to-yellow-500' : 'bg-gradient-to-r from-emerald-500 to-green-500'}`}
                          style={{ width: `${pf}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-sm text-slate-700 font-semibold w-12 text-right">
                      {pf}%
                    </span>
                  </div>
                </button>

                {/* Botões de mover fase */}
                <div className="flex flex-col pr-2">
                  <button
                    type="button"
                    title="Mover fase para cima"
                    className={`p-1 rounded hover:bg-gray-100 ${!canUpFase ? "opacity-40 cursor-not-allowed" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canUpFase) handleMoverFase(fase.id!, "up");
                    }}
                    disabled={!canUpFase}
                  >
                    <ChevronUp className="w-4 h-4 text-gray-500" />
                  </button>
                  <button
                    type="button"
                    title="Mover fase para baixo"
                    className={`p-1 rounded hover:bg-gray-100 ${!canDownFase ? "opacity-40 cursor-not-allowed" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canDownFase) handleMoverFase(fase.id!, "down");
                    }}
                    disabled={!canDownFase}
                  >
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  </button>
                </div>
              </div>

              {/* Tasks */}
              {isOpen && (
                <div className="border-t divide-y">
                  {(fase.tarefas || []).map((tarefa, tarefaIndex, arrTarefas) => {
                    const isTaskOpen = tarefasAbertas.has(
                      `${fase.id}/${tarefa.id}`
                    );
                    const canUpTask = tarefaIndex > 0;
                    const canDownTask = tarefaIndex < (arrTarefas?.length || 0) - 1;
                    const progressoTarefaAtual = progressoTarefa(tarefa);

                    return (
                      <div key={tarefa.id} className="bg-slate-50/50">
                        {/* Task header */}
                        <div className="flex items-center justify-between gap-2 px-2">
                          <button
                            onClick={() => toggleTarefa(fase.id!, tarefa.id!)}
                            className={`flex-1 px-2 py-2 flex items-center gap-2 hover:bg-white/70 transition-colors rounded ${
                              tarefa.ativo === false ? "opacity-50" : ""
                            }`}
                          >
                            {isTaskOpen ? (
                              <ChevronDown className="w-4 h-4 text-gray-400" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-gray-400" />
                            )}
                            <h4
                              className={
                                tarefa.concluida ? "line-through" : undefined
                              }
                            >
                              {tarefa.titulo}
                            </h4>
                          </button>
                          {/* Ações editar/excluir tarefa */}
                          <div className="flex items-center gap-1 pr-1">
                            <button
                              type="button"
                              title="Editar tarefa"
                              className="p-1 rounded hover:bg-gray-100"
                              onClick={() => handleEditarTarefa(fase.id!, tarefa.id!)}
                            >
                              <Pencil className="w-4 h-4 text-gray-600" />
                            </button>
                            <button
                              type="button"
                              title="Excluir tarefa"
                              className="p-1 rounded hover:bg-red-50"
                              onClick={() => handleExcluirTarefa(fase.id!, tarefa.id!)}
                            >
                              <X className="w-4 h-4 text-red-500" />
                            </button>
                          </div>
                          
                          {/* Setas mover tarefa + Campo de data de conclusão */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Mover tarefa para cima"
                              className={`p-1 rounded hover:bg-gray-100 ${!canUpTask ? "opacity-40 cursor-not-allowed" : ""}`}
                              onClick={() => canUpTask && handleMoverTarefa(fase.id!, tarefa.id!, "up")}
                              disabled={!canUpTask}
                            >
                              <ChevronUp className="w-4 h-4 text-gray-500" />
                            </button>
                            <button
                              type="button"
                              title="Mover tarefa para baixo"
                              className={`p-1 rounded hover:bg-gray-100 ${!canDownTask ? "opacity-40 cursor-not-allowed" : ""}`}
                              onClick={() => canDownTask && handleMoverTarefa(fase.id!, tarefa.id!, "down")}
                              disabled={!canDownTask}
                            >
                              <ChevronDown className="w-4 h-4 text-gray-500" />
                            </button>
                          </div>

                          {/* Campo de data de conclusão */}
                          <input
                            type="date"
                            value={(tarefa as any).data_conclusao || ""}
                            onChange={async (e) => {
                              const novaData = e.target.value;
                              try {
                                const tarefaRef = doc(db, "projetos", projetoId, "fases", fase.id!, "tarefas", tarefa.id!);
                                await updateDoc(tarefaRef, { 
                                  data_conclusao: novaData 
                                });
                                
                                // Recarregar a tarefa do Firestore para confirmar persistência
                                const tarefaSnap = await getDoc(tarefaRef);
                                if (tarefaSnap.exists()) {
                                  const tarefaAtualizada = { id: tarefaSnap.id, ...tarefaSnap.data() } as any;
                                  
                                  // Atualizar localmente com os dados confirmados do Firestore
                                  setFases(prev => prev.map(f =>
                                    f.id === fase.id ? {
                                      ...f,
                                      tarefas: f.tarefas?.map(t =>
                                        t.id === tarefa.id ? { ...t, ...tarefaAtualizada } : t
                                      )
                                    } : f
                                  ));
                                  
                                  console.log("Data salva e confirmada:", tarefaAtualizada.data_conclusao);
                                }
                              } catch (error) {
                                console.error("Erro ao salvar data:", error);
                                alert("Erro ao salvar data de conclusão");
                              }
                            }}
                            className="border rounded px-2 py-1 text-xs w-32"
                            placeholder="Data conclusão"
                          />
                          
                          {/* Progresso da tarefa ao lado do toggle */}
                          <span className="text-xs text-gray-600 font-medium min-w-[40px] text-center">
                            {progressoTarefaAtual}%
                          </span>
                          
                          {/* Botão de ativar/desativar tarefa */}
                          <ToggleSwitch
                            checked={tarefa.ativo !== false}
                            onChange={async (checked) => {
                              try {
                                // UI otimista - atualiza visualmente primeiro
                                setFases(prev => prev.map(f =>
                                  f.id === fase.id ? {
                                    ...f,
                                    tarefas: f.tarefas?.map(t =>
                                      t.id === tarefa.id ? { ...t, ativo: checked } : t
                                    )
                                  } : f
                                ));

                                // Salvar no Firestore
                                await updateDoc(
                                  doc(db, "projetos", projetoId, "fases", fase.id!, "tarefas", tarefa.id!),
                                  { ativo: checked }
                                );

                                // Se a tarefa está aberta, recarregar subtarefas antes de recalcular
                                const key = `${fase.id}/${tarefa.id}`;
                                if (tarefasAbertas.has(key)) {
                                  await carregarSubtarefas(fase.id!, tarefa.id!);
                                }

                                // Recalcular progresso da fase
                                await recomputeFromFase(projetoId, fase.id!);

                                // Aguardar um momento para o Firestore processar
                                await new Promise(resolve => setTimeout(resolve, 100));

                                // Recarregar dados atualizados
                                const projetoRef = doc(db, "projetos", projetoId);
                                const projetoSnap = await getDoc(projetoRef);
                                if (projetoSnap.exists()) {
                                  setProjeto({ id: projetoSnap.id, ...projetoSnap.data() });
                                }

                                // Recarregar fase atualizada com novo progresso
                                const faseRef = doc(db, "projetos", projetoId, "fases", fase.id!);
                                const faseSnap = await getDoc(faseRef);
                                if (faseSnap.exists()) {
                                  setFases(prev => prev.map(f =>
                                    f.id === fase.id
                                      ? { ...f, progresso_fase: (faseSnap.data() as any).progresso_fase }
                                      : f
                                  ));
                                }
                              } catch (err) {
                                console.error('Erro ao alternar status da tarefa:', err);
                                // Reverter UI em caso de erro
                                setFases(prev => prev.map(f =>
                                  f.id === fase.id ? {
                                    ...f,
                                    tarefas: f.tarefas?.map(t =>
                                      t.id === tarefa.id ? { ...t, ativo: !checked } : t
                                    )
                                  } : f
                                ));
                              }
                            }}
                            disabled={loading}
                            labelOn="Ativa"
                            labelOff="Desativada"
                          />
                        </div>

                        {/* Subtasks */}
                        {isTaskOpen && (
                          <div className="px-4 py-2 space-y-2 bg-white">
                            {(tarefa.subtarefas || [])
                              // Oculta a subatividade padrão "Status" (Pendente/Andamento/Realizado)
                              .filter(sub => (sub.titulo || '').toLowerCase() !== 'status')
                              .map((sub, subIndex, arrSubs) => (
                              <SubtarefaItem
                                key={sub.id}
                                sub={sub}
                                onUpdate={updates =>
                                  handleUpdateSub(
                                    fase.id!,
                                    tarefa.id!,
                                    sub.id!,
                                    updates
                                  )
                                }
                                onSelectOption={label =>
                                  handleSelecionarOpcao(
                                    fase.id!,
                                    tarefa.id!,
                                    sub.id!,
                                    label
                                  )
                                }
                                onMoveUp={() => handleMoverSubtarefa(fase.id!, tarefa.id!, sub.id!, "up")}
                                onMoveDown={() => handleMoverSubtarefa(fase.id!, tarefa.id!, sub.id!, "down")}
                                canMoveUp={subIndex > 0}
                                canMoveDown={subIndex < (arrSubs?.length || 0) - 1}
                                onEdit={() => handleEditarSubtarefa(fase.id!, tarefa.id!, sub.id!)}
                                onDelete={() => handleExcluirSubtarefa(fase.id!, tarefa.id!, sub.id!)}
                              />
                            ))}
                            
                            {/* Botão Nova Subtarefa */}
                            <button
                              onClick={() => {
                                setSubtarefaContext({ faseId: fase.id!, tarefaId: tarefa.id! });
                                setShowModalNovaSubtarefa(true);
                              }}
                              className="flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Nova Subtarefa</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  
                  {/* Botão Nova Tarefa na raiz da fase */}
                  <div className="px-4 py-3 bg-gradient-to-r from-emerald-50 to-green-50 border-t">
                    <button
                      onClick={() => {
                        setTarefaContext({ faseId: fase.id! });
                        setShowModalNovaTarefa(true);
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-sm hover:shadow transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nova Tarefa</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Nova Fase */}
      {showModalNovaFase && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4">Nova Fase</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nome da Fase *
                </label>
                <input
                  type="text"
                  value={dadosNovaFase.nome}
                  onChange={(e) => setDadosNovaFase({ ...dadosNovaFase, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="Ex: Homologação"
                  disabled={criando}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Descrição (Opcional)
                </label>
                <textarea
                  value={dadosNovaFase.descricao}
                  onChange={(e) => setDadosNovaFase({ ...dadosNovaFase, descricao: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="Descrição da fase..."
                  rows={3}
                  disabled={criando}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowModalNovaFase(false);
                  setDadosNovaFase({ nome: "", descricao: "" });
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                disabled={criando}
              >
                Cancelar
              </button>
              <button
                onClick={handleCriarNovaFase}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400"
                disabled={criando}
              >
                {criando ? "Criando..." : "Criar Fase"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Tarefa */}
      {showModalNovaTarefa && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4">Nova Tarefa</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Título da Tarefa *
                </label>
                <input
                  type="text"
                  value={dadosNovaTarefa.titulo}
                  onChange={(e) => setDadosNovaTarefa({ ...dadosNovaTarefa, titulo: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="Ex: Validar integração"
                  disabled={criando}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Descrição (Opcional)
                </label>
                <textarea
                  value={dadosNovaTarefa.descricao}
                  onChange={(e) => setDadosNovaTarefa({ ...dadosNovaTarefa, descricao: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="Descrição da tarefa..."
                  rows={3}
                  disabled={criando}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowModalNovaTarefa(false);
                  setDadosNovaTarefa({ titulo: "", descricao: "" });
                  setTarefaContext(null);
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                disabled={criando}
              >
                Cancelar
              </button>
              <button
                onClick={handleCriarNovaTarefa}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400"
                disabled={criando}
              >
                {criando ? "Criando..." : "Criar Tarefa"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Subtarefa */}
      {showModalNovaSubtarefa && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4">Nova Subtarefa</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Título da Subtarefa *
                </label>
                <input
                  type="text"
                  value={dadosNovaSubtarefa.titulo}
                  onChange={(e) => setDadosNovaSubtarefa({ ...dadosNovaSubtarefa, titulo: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Ex: Validar certificado"
                  disabled={criando}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo *
                </label>
                <select
                  value={dadosNovaSubtarefa.tipo}
                  onChange={(e) => setDadosNovaSubtarefa({ ...dadosNovaSubtarefa, tipo: e.target.value as "check" | "select" | "custom", opcoes: [] })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={criando}
                >
                  <option value="check">Checkbox (Sim/Não)</option>
                  <option value="select">Select Padrão (Pendente, Em andamento, Realizado)</option>
                  <option value="custom">Select Personalizado (Definir opções)</option>
                </select>
              </div>

              {dadosNovaSubtarefa.tipo === "custom" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Opções do Select
                  </label>
                  
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={dadosNovaSubtarefa.novaOpcao}
                      onChange={(e) => setDadosNovaSubtarefa({ ...dadosNovaSubtarefa, novaOpcao: e.target.value })}
                      className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Digite uma opção"
                      disabled={criando}
                      onKeyPress={(e) => {
                        if (e.key === "Enter" && dadosNovaSubtarefa.novaOpcao.trim()) {
                          setDadosNovaSubtarefa({
                            ...dadosNovaSubtarefa,
                            opcoes: [...dadosNovaSubtarefa.opcoes, dadosNovaSubtarefa.novaOpcao.trim()],
                            novaOpcao: "",
                          });
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        if (dadosNovaSubtarefa.novaOpcao.trim()) {
                          setDadosNovaSubtarefa({
                            ...dadosNovaSubtarefa,
                            opcoes: [...dadosNovaSubtarefa.opcoes, dadosNovaSubtarefa.novaOpcao.trim()],
                            novaOpcao: "",
                          });
                        }
                      }}
                      className="px-3 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200"
                      disabled={criando}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {dadosNovaSubtarefa.opcoes.length > 0 && (
                    <div className="border border-gray-200 rounded-lg p-2 space-y-1">
                      {dadosNovaSubtarefa.opcoes.map((opcao, idx) => (
                        <div key={idx} className="flex items-center justify-between px-2 py-1 bg-gray-50 rounded">
                          <span className="text-sm">{opcao}</span>
                          <button
                            onClick={() => {
                              setDadosNovaSubtarefa({
                                ...dadosNovaSubtarefa,
                                opcoes: dadosNovaSubtarefa.opcoes.filter((_, i) => i !== idx),
                              });
                            }}
                            className="text-red-500 hover:text-red-700 text-xs"
                            disabled={criando}
                          >
                            Remover
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowModalNovaSubtarefa(false);
                  setDadosNovaSubtarefa({ titulo: "", tipo: "check", opcoes: [], novaOpcao: "" });
                  setSubtarefaContext(null);
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                disabled={criando}
              >
                Cancelar
              </button>
              <button
                onClick={handleCriarNovaSubtarefa}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400"
                disabled={criando}
              >
                {criando ? "Criando..." : "Criar Subtarefa"}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

// --- Helper function ---
function addDays(base: Date, days: number) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

// --- Componente interno: seleção de período e exportação PPT ---
function PeriodoExportacao({ projeto, fases }: { projeto: any; fases: Fase[] }) {
  const [preset, setPreset] = useState<"3" | "7" | "15" | "30" | "custom">("7");
  const [inicio, setInicio] = useState<string>("");
  const [fim, setFim] = useState<string>("");

  // Datas padrão com base no preset
  useEffect(() => {
    if (preset !== "custom") {
      const hoje = new Date();
      const dias = parseInt(preset, 10);
      const start = addDays(hoje, -dias);
      setInicio(start.toISOString().slice(0, 10));
      setFim(hoje.toISOString().slice(0, 10));
    }
  }, [preset]);

  const podeExportar = useMemo(() => {
    if (!inicio || !fim) return false;
    const di = new Date(inicio);
    const df = new Date(fim);
    return !isNaN(di.getTime()) && !isNaN(df.getTime()) && di <= df;
  }, [inicio, fim]);

  async function handleExportar() {
    if (!podeExportar) {
      alert("Defina um período válido para exportação.");
      return;
    }
    try {
      // Parse datas como locais, não UTC
      const [yi, mi, di] = inicio.split("-").map(Number);
      const [yf, mf, df] = fim.split("-").map(Number);
      const dataInicio = new Date(yi, mi - 1, di);
      const dataFim = new Date(yf, mf - 1, df);
      
      console.log("=== Exportando Status Report ===");
      console.log("Período:", { inicio: dataInicio.toLocaleDateString(), fim: dataFim.toLocaleDateString() });
      console.log("Fases:", fases.length);
      fases.forEach(f => {
        const tarefasComData = (f.tarefas || []).filter(t => (t as any).data_conclusao);
        console.log(`Fase "${f.nome}": ${tarefasComData.length} tarefas com data`);
        tarefasComData.forEach(t => {
          console.log(`  - Tarefa "${t.titulo}": data=${(t as any).data_conclusao}`);
        });
      });
      
      await exportarStatusReportPPT({
        projeto: {
          id: projeto.id,
          nome: projeto.nome,
          cliente: projeto.cliente,
          produto: projeto.produto,
          consultor: (projeto as any).consultor,
        },
        fases,
        inicio: dataInicio,
        fim: dataFim,
      });
    } catch (e) {
      console.error("Erro ao exportar:", e);
      alert("Não foi possível gerar o Status Report.");
    }
  }

  return (
    <div className="flex items-center gap-2 bg-white border rounded-lg p-2">
      <span className="text-sm text-slate-700 font-medium">Status Report:</span>
      <select
        value={preset}
        onChange={(e) => setPreset(e.target.value as any)}
        className="border rounded px-2 py-1 text-sm"
      >
        <option value="3">3 dias</option>
        <option value="7">7 dias</option>
        <option value="15">15 dias</option>
        <option value="30">30 dias</option>
        <option value="custom">Período personalizado</option>
      </select>

      <input
        type="date"
        value={inicio}
        onChange={(e) => setInicio(e.target.value)}
        className="border rounded px-2 py-1 text-sm"
        aria-label="Início"
        disabled={preset !== "custom"}
      />
      <input
        type="date"
        value={fim}
        onChange={(e) => setFim(e.target.value)}
        className="border rounded px-2 py-1 text-sm"
        aria-label="Fim"
        disabled={preset !== "custom"}
      />

      <button
        onClick={handleExportar}
        disabled={!podeExportar}
        className="flex items-center gap-2 px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-300 text-sm"
      >
        <span>Exportar Status Report</span>
      </button>
    </div>
  );
}
